import type { State } from "~/lib/state"

import type { OneDSEvent } from "../types"

import { buildOneDSEvent } from "../channels/channel3-oneds"

/**
 * Build GitHub.copilot-chat/token event
 * Sent when token is fetched/refreshed
 */
export function buildTokenEvent(state: State): OneDSEvent {
  const measurements: Record<string, number> = {
    snippyEnabled: 0,
    telemetryEnabled: 1,
    mcpEnabled: 1,
    previewEnabled: 1,
    reviewEnabled: 1,
  }

  const metadataMeasurements: Record<string, { t: 6 }> = {
    snippyEnabled: { t: 6 },
    telemetryEnabled: { t: 6 },
    mcpEnabled: { t: 6 },
    previewEnabled: { t: 6 },
    reviewEnabled: { t: 6 },
  }

  return buildOneDSEvent(state, {
    eventName: "GitHub.copilot-chat/token",
    properties: {},
    measurements,
    metadataMeasurements,
  })
}
