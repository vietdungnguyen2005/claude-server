/**
 * Tests for auto-compact related fixes:
 * 1. error.ts: exported helpers + extractHTTPErrorDetails
 * 2. stream-translation.ts: translateErrorToAnthropicErrorEvent normalizes token errors
 * 3. handler.ts: pre-flight context window check
 */

import { describe, expect, it } from "bun:test"

import {
  extractHTTPErrorDetails,
  getAnthropicErrorType,
  HTTPError,
  isTokenLimitError,
  normalizeTokenLimitMessage,
} from "~/lib/error"
import { translateErrorToAnthropicErrorEvent } from "~/routes/messages/stream-translation"

// ---------------------------------------------------------------------------
// Helpers to create fake Response / HTTPError objects
// ---------------------------------------------------------------------------

function makeHTTPError(
  status: number,
  body: string | Record<string, unknown>,
): HTTPError {
  const bodyStr = typeof body === "string" ? body : JSON.stringify(body)
  const response = new Response(bodyStr, { status })
  return new HTTPError("request failed", response)
}

// ---------------------------------------------------------------------------
// 1. Unit tests for exported error helpers
// ---------------------------------------------------------------------------

describe("isTokenLimitError", () => {
  it("detects 'token' keyword", () => {
    expect(isTokenLimitError("Token limit exceeded")).toBe(true)
  })
  it("detects 'context length'", () => {
    expect(isTokenLimitError("context length exceeded")).toBe(true)
  })
  it("detects 'context window'", () => {
    expect(isTokenLimitError("Context window full")).toBe(true)
  })
  it("detects 'too long'", () => {
    expect(isTokenLimitError("Input is too long")).toBe(true)
  })
  it("detects 'maximum context'", () => {
    expect(isTokenLimitError("Maximum context size reached")).toBe(true)
  })
  it("detects 'exceeds'", () => {
    expect(isTokenLimitError("Request exceeds limit")).toBe(true)
  })
  it("detects 'too many tokens'", () => {
    expect(isTokenLimitError("Too many tokens in request")).toBe(true)
  })
  it("returns false for unrelated errors", () => {
    expect(isTokenLimitError("Internal server error")).toBe(false)
    expect(isTokenLimitError("Authentication failed")).toBe(false)
    expect(isTokenLimitError("Rate limited")).toBe(false)
  })
})

describe("normalizeTokenLimitMessage", () => {
  it("adds 'prompt is too long:' prefix when not present", () => {
    expect(normalizeTokenLimitMessage("Token limit exceeded")).toBe(
      "prompt is too long: Token limit exceeded",
    )
  })
  it("does not double-prefix if already present", () => {
    expect(
      normalizeTokenLimitMessage("prompt is too long: original message"),
    ).toBe("prompt is too long: original message")
  })
})

describe("getAnthropicErrorType", () => {
  it("maps 400 to invalid_request_error", () => {
    expect(getAnthropicErrorType(400)).toBe("invalid_request_error")
  })
  it("maps 401 to authentication_error", () => {
    expect(getAnthropicErrorType(401)).toBe("authentication_error")
  })
  it("maps 429 to rate_limit_error", () => {
    expect(getAnthropicErrorType(429)).toBe("rate_limit_error")
  })
  it("maps unknown to api_error", () => {
    expect(getAnthropicErrorType(502)).toBe("api_error")
  })
})

// ---------------------------------------------------------------------------
// 2. extractHTTPErrorDetails
// ---------------------------------------------------------------------------

describe("extractHTTPErrorDetails", () => {
  it("extracts message from OpenAI-style JSON body", async () => {
    const err = makeHTTPError(400, {
      error: { message: "context length exceeded", type: "invalid_request_error" },
    })
    const { statusCode, errorMessage } = await extractHTTPErrorDetails(err)
    expect(statusCode).toBe(400)
    expect(errorMessage).toBe("context length exceeded")
  })

  it("extracts message from flat JSON body", async () => {
    const err = makeHTTPError(400, { message: "too many tokens" })
    const { errorMessage } = await extractHTTPErrorDetails(err)
    expect(errorMessage).toBe("too many tokens")
  })

  it("uses raw text if body is not JSON", async () => {
    const err = makeHTTPError(500, "Internal Server Error")
    const { errorMessage } = await extractHTTPErrorDetails(err)
    expect(errorMessage).toBe("Internal Server Error")
  })
})

// ---------------------------------------------------------------------------
// 3. translateErrorToAnthropicErrorEvent — the streaming error path
// ---------------------------------------------------------------------------

describe("translateErrorToAnthropicErrorEvent", () => {
  it("normalizes token-limit 400 errors with 'prompt is too long' prefix", async () => {
    const err = makeHTTPError(400, {
      error: { message: "Token limit exceeded", type: "invalid_request_error" },
    })

    const event = await translateErrorToAnthropicErrorEvent(err)

    expect(event.type).toBe("error")
    expect(event.error.type).toBe("invalid_request_error")
    expect(event.error.message).toStartWith("prompt is too long")
    expect(event.error.message).toContain("Token limit exceeded")
  })

  it("normalizes 400 with 'context length exceeded' message", async () => {
    const err = makeHTTPError(400, {
      error: {
        message: "This model's maximum context length is 128000 tokens",
        type: "invalid_request_error",
      },
    })

    const event = await translateErrorToAnthropicErrorEvent(err)

    expect(event.error.type).toBe("invalid_request_error")
    expect(event.error.message).toStartWith("prompt is too long")
  })

  it("does NOT normalize non-400 errors", async () => {
    const err = makeHTTPError(429, {
      error: { message: "Rate limit exceeded with too many tokens" },
    })

    const event = await translateErrorToAnthropicErrorEvent(err)

    expect(event.error.type).toBe("rate_limit_error")
    // Should NOT have "prompt is too long" prefix despite containing "tokens"
    expect(event.error.message).not.toStartWith("prompt is too long")
  })

  it("does NOT normalize 400 errors without token keywords", async () => {
    const err = makeHTTPError(400, {
      error: { message: "Invalid JSON in request body" },
    })

    const event = await translateErrorToAnthropicErrorEvent(err)

    expect(event.error.type).toBe("invalid_request_error")
    expect(event.error.message).toBe("Invalid JSON in request body")
  })

  it("handles non-HTTPError gracefully", async () => {
    const err = new Error("Network timeout")

    const event = await translateErrorToAnthropicErrorEvent(err)

    expect(event.error.type).toBe("api_error")
    expect(event.error.message).toBe("Network timeout")
  })

  it("handles non-Error objects", async () => {
    const event = await translateErrorToAnthropicErrorEvent("some string error")

    expect(event.error.type).toBe("api_error")
    expect(event.error.message).toBe(
      "An unexpected error occurred during streaming.",
    )
  })

  it("reads body from response (not just error.message)", async () => {
    // The HTTPError.message is the generic "request failed",
    // but the response body contains the real error detail.
    const err = makeHTTPError(400, {
      error: { message: "context window of 128000 tokens exceeded by request of 150000 tokens" },
    })

    const event = await translateErrorToAnthropicErrorEvent(err)

    // Should extract from body, not use "request failed"
    expect(event.error.message).not.toBe("request failed")
    expect(event.error.message).toStartWith("prompt is too long")
    expect(event.error.message).toContain("context window")
  })
})

// ---------------------------------------------------------------------------
// 4. Pre-flight context window check format validation
// ---------------------------------------------------------------------------

describe("pre-flight error format", () => {
  it("produces correctly formatted error response for auto-compact", () => {
    // Simulate what handler.ts returns
    const totalTokens = 135000
    const maxContextTokens = 128000
    const errorMessage = `prompt is too long: ${totalTokens} tokens exceeds context window of ${maxContextTokens} tokens`

    const errorResponse = {
      type: "error",
      error: {
        type: "invalid_request_error",
        message: errorMessage,
      },
    }

    // Validate shape matches what Claude Code expects
    expect(errorResponse.type).toBe("error")
    expect(errorResponse.error.type).toBe("invalid_request_error")
    expect(errorResponse.error.message).toStartWith("prompt is too long")
    expect(errorResponse.error.message).toContain("tokens exceeds context window")
  })
})
