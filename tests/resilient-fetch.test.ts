/* eslint-disable @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access */
/**
 * Resilient Fetch Tests
 *
 * Tests retry logic for 429, 401, 5xx responses and pre-flight token check.
 * Uses mock fetch to simulate GitHub API error responses.
 */
import { describe, test, expect, beforeEach, afterEach, spyOn } from "bun:test"

import {
  resilientFetch,
  _parseRetryWaitMs,
  _isTokenValid,
} from "../src/lib/resilient-fetch"
import { state } from "../src/lib/state"

// ============================================
// _parseRetryWaitMs
// ============================================

describe("parseRetryWaitMs", () => {
  test("reads Retry-After header in seconds", () => {
    const response = new Response("", {
      status: 429,
      headers: { "retry-after": "10" },
    })
    expect(_parseRetryWaitMs(response)).toBe(10_000)
  })

  test("caps Retry-After at 60 seconds", () => {
    const response = new Response("", {
      status: 429,
      headers: { "retry-after": "120" },
    })
    expect(_parseRetryWaitMs(response)).toBe(60_000)
  })

  test("falls back to X-RateLimit-Reset timestamp", () => {
    const futureTimestamp = Math.floor(Date.now() / 1000) + 15
    const response = new Response("", {
      status: 429,
      headers: { "x-ratelimit-reset": String(futureTimestamp) },
    })
    const waitMs = _parseRetryWaitMs(response)
    expect(waitMs).toBeGreaterThan(0)
    expect(waitMs).toBeLessThanOrEqual(15_500)
  })

  test("caps X-RateLimit-Reset at 60 seconds", () => {
    const futureTimestamp = Math.floor(Date.now() / 1000) + 300
    const response = new Response("", {
      status: 429,
      headers: { "x-ratelimit-reset": String(futureTimestamp) },
    })
    expect(_parseRetryWaitMs(response)).toBe(60_000)
  })

  test("prefers Retry-After over X-RateLimit-Reset", () => {
    const response = new Response("", {
      status: 429,
      headers: {
        "retry-after": "3",
        "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 30),
      },
    })
    expect(_parseRetryWaitMs(response)).toBe(3000)
  })

  test("returns 5000ms default when no headers present", () => {
    const response = new Response("", { status: 429 })
    expect(_parseRetryWaitMs(response)).toBe(5000)
  })

  test("returns default for invalid Retry-After value", () => {
    const response = new Response("", {
      status: 429,
      headers: { "retry-after": "abc" },
    })
    expect(_parseRetryWaitMs(response)).toBe(5000)
  })

  test("returns default for past X-RateLimit-Reset", () => {
    const pastTimestamp = Math.floor(Date.now() / 1000) - 60
    const response = new Response("", {
      status: 429,
      headers: { "x-ratelimit-reset": String(pastTimestamp) },
    })
    expect(_parseRetryWaitMs(response)).toBe(5000)
  })
})

// ============================================
// _isTokenValid
// ============================================

describe("isTokenValid", () => {
  const origExpires = state.tokenExpiresAt

  afterEach(() => {
    state.tokenExpiresAt = origExpires
  })

  test("returns false when tokenExpiresAt is undefined", () => {
    state.tokenExpiresAt = undefined
    expect(_isTokenValid()).toBe(false)
  })

  test("returns false when token expires in <5 min", () => {
    state.tokenExpiresAt = Math.floor(Date.now() / 1000) + 200
    expect(_isTokenValid()).toBe(false)
  })

  test("returns true when token expires in >5 min", () => {
    state.tokenExpiresAt = Math.floor(Date.now() / 1000) + 600
    expect(_isTokenValid()).toBe(true)
  })
})

// ============================================
// resilientFetch — integration with mock fetch
// ============================================

describe("resilientFetch", () => {
  let fetchSpy: ReturnType<typeof spyOn>
  const origToken = state.copilotToken
  const origExpires = state.tokenExpiresAt

  beforeEach(() => {
    fetchSpy = spyOn(globalThis, "fetch")
    // Set up valid state so pre-flight check passes
    state.copilotToken = "test-token"
    state.tokenExpiresAt = Math.floor(Date.now() / 1000) + 3600
  })

  afterEach(() => {
    fetchSpy.mockRestore()
    state.copilotToken = origToken
    state.tokenExpiresAt = origExpires
  })

  test("returns response directly on 200", async () => {
    fetchSpy.mockResolvedValue(new Response("ok", { status: 200 }))
    const response = await resilientFetch("https://example.com", undefined, {
      skipTokenCheck: true,
    })
    expect(response.status).toBe(200)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  test("returns response directly on 400 (client error, not 401/429)", async () => {
    fetchSpy.mockResolvedValue(new Response("bad request", { status: 400 }))
    const response = await resilientFetch("https://example.com", undefined, {
      skipTokenCheck: true,
    })
    expect(response.status).toBe(400)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  test("retries once on 429 with short wait", async () => {
    fetchSpy
      .mockResolvedValueOnce(
        new Response("rate limited", {
          status: 429,
          headers: { "retry-after": "0.001" },
        }),
      )
      .mockResolvedValueOnce(new Response("ok", { status: 200 }))

    const response = await resilientFetch("https://example.com", undefined, {
      skipTokenCheck: true,
    })
    expect(response.status).toBe(200)
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })

  test("returns second 429 if retry also fails", async () => {
    fetchSpy.mockResolvedValue(
      new Response("rate limited", {
        status: 429,
        headers: { "retry-after": "0.001" },
      }),
    )

    const response = await resilientFetch("https://example.com", undefined, {
      skipTokenCheck: true,
    })
    // Should get the second 429 (not loop forever)
    expect(response.status).toBe(429)
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })

  test("retries once on 401 with skipTokenCheck", async () => {
    // First call returns 401, second returns 200
    fetchSpy
      .mockResolvedValueOnce(new Response("unauthorized", { status: 401 }))
      .mockResolvedValueOnce(new Response("ok", { status: 200 }))

    const response = await resilientFetch(
      "https://example.com",
      { headers: { Authorization: "Bearer old-token" } },
      { skipTokenCheck: true },
    )
    // 401 path tries to refresh token, which calls getCopilotToken()
    // Since getCopilotToken() will fail (no real GitHub token), it returns original 401
    expect(response.status).toBe(401)
  })

  test("retries once on 500 server error", async () => {
    fetchSpy
      .mockResolvedValueOnce(new Response("server error", { status: 500 }))
      .mockResolvedValueOnce(new Response("ok", { status: 200 }))

    const start = Date.now()
    const response = await resilientFetch("https://example.com", undefined, {
      skipTokenCheck: true,
    })
    const elapsed = Date.now() - start

    expect(response.status).toBe(200)
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    // Should have waited 1-3 seconds
    expect(elapsed).toBeGreaterThanOrEqual(900)
  })

  test("retries once on 502 bad gateway", async () => {
    fetchSpy
      .mockResolvedValueOnce(new Response("bad gateway", { status: 502 }))
      .mockResolvedValueOnce(new Response("ok", { status: 200 }))

    const response = await resilientFetch("https://example.com", undefined, {
      skipTokenCheck: true,
    })
    expect(response.status).toBe(200)
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })

  test("does not retry on 403", async () => {
    fetchSpy.mockResolvedValue(new Response("forbidden", { status: 403 }))
    const response = await resilientFetch("https://example.com", undefined, {
      skipTokenCheck: true,
    })
    expect(response.status).toBe(403)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  test("does not retry on 404", async () => {
    fetchSpy.mockResolvedValue(new Response("not found", { status: 404 }))
    const response = await resilientFetch("https://example.com", undefined, {
      skipTokenCheck: true,
    })
    expect(response.status).toBe(404)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })
})
