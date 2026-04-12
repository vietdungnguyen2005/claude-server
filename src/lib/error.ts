import type { Context } from "hono"
import type { ContentfulStatusCode } from "hono/utils/http-status"

import consola from "consola"

export class HTTPError extends Error {
  response: Response

  constructor(message: string, response: Response) {
    super(message)
    this.response = response
  }
}

/**
 * Map HTTP status codes to Anthropic API error types.
 * See: https://docs.anthropic.com/en/api/errors
 */
export function getAnthropicErrorType(statusCode: number): string {
  switch (statusCode) {
    case 400: {
      return "invalid_request_error"
    }
    case 401: {
      return "authentication_error"
    }
    case 403: {
      return "permission_error"
    }
    case 404: {
      return "not_found_error"
    }
    case 413: {
      return "request_too_large"
    }
    case 429: {
      return "rate_limit_error"
    }
    case 529: {
      return "overloaded_error"
    }
    default: {
      return "api_error"
    }
  }
}

/**
 * Detect if an error message is about context window / token limits being exceeded.
 */
export function isTokenLimitError(message: string): boolean {
  const lower = message.toLowerCase()
  return (
    lower.includes("token")
    || lower.includes("context length")
    || lower.includes("context window")
    || lower.includes("too long")
    || lower.includes("maximum context")
    || lower.includes("exceeds")
    || lower.includes("too many tokens")
  )
}

/**
 * Normalize token-limit error messages into the format Claude Code recognizes.
 * Claude Code checks for "prompt is too long" pattern in invalid_request_error.
 */
export function normalizeTokenLimitMessage(originalMessage: string): string {
  if (originalMessage.startsWith("prompt is too long")) {
    return originalMessage
  }
  return `prompt is too long: ${originalMessage}`
}

/**
 * Forward errors to the client in Anthropic API error format.
 *
 * Anthropic format:
 * {
 *   "type": "error",
 *   "error": {
 *     "type": "invalid_request_error",
 *     "message": "prompt is too long: ..."
 *   }
 * }
 */

/**
 * Extract the human-readable error message from an HTTPError's response body.
 * Tries to parse JSON first (OpenAI/Copilot format), falls back to raw text.
 * Returns the extracted message and the HTTP status code.
 */
export async function extractHTTPErrorDetails(error: HTTPError): Promise<{
  statusCode: number
  errorMessage: string
}> {
  const statusCode = error.response.status
  let errorText: string

  try {
    errorText = await error.response.text()
  } catch {
    // Response body may have already been consumed
    errorText = error.message
  }

  let errorMessage = errorText

  // Try to extract the message from JSON error responses
  // OpenAI/Copilot format: { "error": { "message": "..." } }
  try {
    const errorJson = JSON.parse(errorText) as Record<string, unknown>
    const errorObj = errorJson.error as Record<string, unknown> | undefined
    if (errorObj?.message && typeof errorObj.message === "string") {
      errorMessage = errorObj.message
    } else if (errorJson.message && typeof errorJson.message === "string") {
      errorMessage = errorJson.message
    }
  } catch {
    // errorText is not JSON, use as-is
  }

  return { statusCode, errorMessage }
}

export async function forwardError(c: Context, error: unknown) {
  consola.error("Error occurred:", error)

  if (error instanceof HTTPError) {
    const { statusCode, errorMessage: rawMessage } =
      await extractHTTPErrorDetails(error)

    let errorMessage = rawMessage
    consola.error("HTTP error:", errorMessage)

    const errorType = getAnthropicErrorType(statusCode)

    // For 400 errors about token limits, normalize the message
    // so Claude Code recognizes it and triggers auto-compact
    if (statusCode === 400 && isTokenLimitError(errorMessage)) {
      errorMessage = normalizeTokenLimitMessage(errorMessage)
    }

    // Forward rate-limit headers so Claude Code can use server-specified wait time
    // instead of falling back to default exponential backoff
    if (statusCode === 429) {
      const retryAfter = error.response.headers.get("retry-after")
      if (retryAfter) {
        c.header("retry-after", retryAfter)
      }
      const userRetryAfter = error.response.headers.get("x-ratelimit-user-retry-after")
      if (userRetryAfter) {
        c.header("x-ratelimit-user-retry-after", userRetryAfter)
      }
    }

    // Return in Anthropic API error format
    return c.json(
      {
        type: "error",
        error: {
          type: errorType,
          message: errorMessage,
        },
      },
      statusCode as ContentfulStatusCode,
    )
  }

  // Non-HTTP errors (unexpected exceptions)
  return c.json(
    {
      type: "error",
      error: {
        type: "api_error",
        message: (error as Error).message,
      },
    },
    500,
  )
}
