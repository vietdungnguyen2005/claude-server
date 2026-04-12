import type { ModelsResponse } from "~/services/copilot/get-models"
import type { TelemetryState } from "~/telemetry/state"

export interface State {
  githubToken?: string
  copilotToken?: string

  accountType: string
  models?: ModelsResponse
  vsCodeVersion?: string
  copilotChatVersion?: string

  // VS Code session/machine identifiers
  sessionId?: string
  machineId?: string

  // Token expiration tracking
  tokenExpiresAt?: number

  // Proxy base URL (parsed from token's proxy-ep claim)
  proxyBaseUrl?: string

  // API base URL (parsed from token's api-ep claim) — Bug 1.9 fix
  apiBaseUrl?: string

  // Telemetry fields (extracted from token response)
  trackingId?: string
  telemetryEndpoint?: string
  sku?: string

  // Telemetry subsystem state (undefined = disabled/not initialized)
  telemetry?: TelemetryState

  manualApprove: boolean
  rateLimitWait: boolean
  showToken: boolean

  // Rate limiting configuration
  rateLimitSeconds?: number
  lastRequestTimestamp?: number

}

export const state: State = {
  accountType: "individual",
  manualApprove: false,
  rateLimitWait: false,
  showToken: false,
}
