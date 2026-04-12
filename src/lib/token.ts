import consola from "consola"
import fs from "node:fs/promises"

import { PATHS } from "~/lib/paths"
import { getCopilotToken } from "~/services/github/get-copilot-token"
import { getDeviceCode } from "~/services/github/get-device-code"
import { getGitHubUser } from "~/services/github/get-user"
import { pollAccessToken } from "~/services/github/poll-access-token"

import { HTTPError } from "./error"
import { state } from "./state"

const readGithubToken = () => fs.readFile(PATHS.GITHUB_TOKEN_PATH, "utf8")

const writeGithubToken = (token: string) =>
  fs.writeFile(PATHS.GITHUB_TOKEN_PATH, token)

export const setupCopilotToken = async () => {
  const ms = await refreshToken()

  // Display the Copilot token to the screen
  consola.debug("GitHub Copilot Token fetched successfully!")
  if (state.showToken) {
    consola.info("Copilot token:", state.copilotToken)
  }

  // Fire initial telemetry events (settings snapshot)
  fireTokenRefreshTelemetry()

  scheduleRefresh(ms)
}

async function refreshToken(): Promise<number> {
  const tokenResponse = await getCopilotToken()
  state.copilotToken = tokenResponse.token
  state.tokenExpiresAt = tokenResponse.expires_at

  // Extract telemetry-relevant fields
  state.trackingId = tokenResponse.tracking_id
  state.telemetryEndpoint = tokenResponse.endpoints?.telemetry
  state.sku = tokenResponse.sku

  // Parse proxy-ep and api-ep from token claims
  state.proxyBaseUrl = parseTokenEndpoint(tokenResponse.token, "proxy-ep")
  state.apiBaseUrl = parseTokenEndpoint(tokenResponse.token, "api-ep")

  const jitter = Math.floor(Math.random() * 60) + 30
  return Math.max((tokenResponse.refresh_in - jitter) * 1000, 60000)
}

/**
 * Extract a named endpoint from the copilot token's semicolon-delimited claims.
 * Token format: "tid=xxx;exp=xxx;sku=xxx;proxy-ep=host;api-ep=host;..."
 */
function parseTokenEndpoint(
  token: string,
  claimName: string,
): string | undefined {
  try {
    const regex = new RegExp(`${claimName}=([^;]+)`)
    const match = token.match(regex)
    if (match?.[1]) {
      return `https://${match[1]}`
    }
  } catch {
    // Non-fatal
  }
  return undefined
}

function scheduleRefresh(ms: number) {
  setTimeout(async () => {
    consola.debug("Refreshing Copilot token")
    try {
      const nextMs = await refreshToken()
      consola.debug("Copilot token refreshed")
      if (state.showToken) {
        consola.info("Refreshed Copilot token:", state.copilotToken)
      }
      // Fire telemetry on token refresh
      fireTokenRefreshTelemetry()
      scheduleRefresh(nextMs)
    } catch (error) {
      consola.error("Failed to refresh Copilot token:", error)
      // Retry after 60s on failure
      scheduleRefresh(60000)
    }
  }, ms)
}

function fireTokenRefreshTelemetry() {
  if (state.telemetry) {
    // Dynamically import to avoid circular deps
    import("~/telemetry")
      .then(({ onTokenRefresh }) => {
        onTokenRefresh(state)
      })
      .catch(() => {
        // Non-fatal
      })
  }
}

export function ensureValidToken(): boolean {
  if (!state.tokenExpiresAt) return false
  return state.tokenExpiresAt - 300 > Math.floor(Date.now() / 1000)
}

interface SetupGitHubTokenOptions {
  force?: boolean
}

export async function setupGitHubToken(
  options?: SetupGitHubTokenOptions,
): Promise<void> {
  try {
    const githubToken = await readGithubToken()

    if (githubToken && !options?.force) {
      state.githubToken = githubToken
      if (state.showToken) {
        consola.info("GitHub token:", githubToken)
      }
      await logUser()

      return
    }

    consola.info("Not logged in, getting new access token")
    const response = await getDeviceCode()
    consola.debug("Device code response:", response)

    consola.info(
      `Please enter the code "${response.user_code}" in ${response.verification_uri}`,
    )

    const token = await pollAccessToken(response)
    await writeGithubToken(token)
    state.githubToken = token

    if (state.showToken) {
      consola.info("GitHub token:", token)
    }
    await logUser()
  } catch (error) {
    if (error instanceof HTTPError) {
      consola.error("Failed to get GitHub token:", await error.response.json())
      throw error
    }

    consola.error("Failed to get GitHub token:", error)
    throw error
  }
}

async function logUser() {
  const user = await getGitHubUser()
  consola.info(`Logged in as ${user.login}`)
}
