import consola from "consola"

import { getCopilotToken } from "~/services/github/get-copilot-token"

import { state } from "./state"

const MAX_RETRY_WAIT_MS = 60_000

/**
 * Default timeout for fetch requests (5 minutes).
 * Streaming responses from LLMs can take a long time,
 * so we use a generous timeout.
 */
const DEFAULT_FETCH_TIMEOUT_MS = 5 * 60 * 1000

/**
 * Parse wait time from a 429 response.
 * Checks Retry-After header first, then X-RateLimit-Reset.
 */
function parseRetryWaitMs(response: Response): number {
  const retryAfter = response.headers.get("retry-after")
  if (retryAfter) {
    const seconds = Number(retryAfter)
    if (!Number.isNaN(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, MAX_RETRY_WAIT_MS)
    }
  }

  const resetTimestamp = response.headers.get("x-ratelimit-reset")
  if (resetTimestamp) {
    const resetMs = Number(resetTimestamp) * 1000
    const waitMs = resetMs - Date.now()
    if (waitMs > 0) {
      return Math.min(waitMs, MAX_RETRY_WAIT_MS)
    }
  }

  // Default backoff: 5 seconds
  return 5000
}

/**
 * Force-refresh the Copilot token via GitHub API.
 * Updates global state with the new token.
 */
async function forceRefreshToken(): Promise<void> {
  consola.info("Force-refreshing Copilot token...")
  const tokenResponse = await getCopilotToken()
  state.copilotToken = tokenResponse.token
  state.tokenExpiresAt = tokenResponse.expires_at
  state.trackingId = tokenResponse.tracking_id
  state.telemetryEndpoint = tokenResponse.endpoints?.telemetry
  state.sku = tokenResponse.sku
  consola.info("Copilot token refreshed successfully")
}

/**
 * Check if the current Copilot token is still valid (>5 min remaining).
 */
function isTokenValid(): boolean {
  if (!state.tokenExpiresAt) return false
  return state.tokenExpiresAt - 300 > Math.floor(Date.now() / 1000)
}

export interface ResilientFetchOptions {
  /** Skip pre-flight token check (e.g. for non-auth requests) */
  skipTokenCheck?: boolean
  /** Custom timeout in milliseconds (default: 5 minutes) */
  timeoutMs?: number
}

/**
 * Resilient wrapper around fetch() for Copilot API calls.
 *
 * Handles:
 * - Pre-flight token expiry check → refresh before sending
 * - 429 → forward as-is (Claude Code has its own 10-retry exponential backoff)
 * - 401 → force refresh token → retry once
 * - 5xx → wait 1-3s → retry once
 *
 * Only retries ONCE to avoid burst patterns that trigger detection.
 */
export async function resilientFetch(
  input: string | URL | Request,
  init?: RequestInit,
  options?: ResilientFetchOptions,
): Promise<Response> {
  // Pre-flight: refresh token if expired
  if (!options?.skipTokenCheck && !isTokenValid()) {
    try {
      await forceRefreshToken()
    } catch (error) {
      consola.warn("Pre-flight token refresh failed:", error)
    }
  }

  // Add timeout via AbortController
  const timeoutMs = options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

  // Merge with any existing signal from init
  const fetchInit: RequestInit = {
    ...init,
    signal: controller.signal,
  }

  let response: Response
  try {
    response = await fetch(input, fetchInit)
  } catch (error) {
    clearTimeout(timeoutId)
    if (controller.signal.aborted) {
      consola.error(`Fetch timed out after ${timeoutMs}ms`)
    }
    throw error
  }
  clearTimeout(timeoutId)


  // Success or client error (4xx except 401/429) — return as-is
  if (
    response.ok
    || (response.status < 500
      && response.status !== 429
      && response.status !== 401)
  ) {
    return response
  }

  // 429: Rate limited — forward to caller (Claude Code has its own retry logic).
  // Retrying here would double the request volume since Claude Code retries up to 10 times.
  if (response.status === 429) {
    consola.warn(
      "Rate limited (429). Forwarding to client (Claude Code will handle retry).",
    )
    return response
  }

  // 401: Token expired/invalid — refresh then retry once
  if (response.status === 401) {
    consola.warn("Unauthorized (401). Refreshing token and retrying...")
    try {
      await forceRefreshToken()

      // Rebuild Authorization header with new token
      const retryInit = rebuildAuthHeader(init)
      return await fetch(input, retryInit)
    } catch (error) {
      consola.error("Token refresh failed:", error)
      return response
    }
  }

  // 5xx: Server error — short backoff then retry once
  if (response.status >= 500) {
    const backoffMs = 1000 + Math.floor(Math.random() * 2000)
    consola.warn(
      `Server error (${response.status}). Retrying in ${backoffMs}ms...`,
    )
    await new Promise((resolve) => setTimeout(resolve, backoffMs))

    return fetch(input, init)
  }

  return response
}

/**
 * Rebuild init with updated Authorization header from current state.
 */
function rebuildAuthHeader(init?: RequestInit): RequestInit | undefined {
  if (!init?.headers || !state.copilotToken) return init

  const headers = new Headers(init.headers)
  headers.set("Authorization", `Bearer ${state.copilotToken}`)

  return { ...init, headers }
}

// Export for testing
export { isTokenValid as _isTokenValid, parseRetryWaitMs as _parseRetryWaitMs }
