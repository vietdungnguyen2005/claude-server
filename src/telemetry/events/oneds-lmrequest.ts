import type { State } from "~/lib/state"

import type { ApiRequestMetrics, OneDSEvent } from "../types"

import { buildOneDSEvent } from "../channels/channel3-oneds"

/**
 * Build GitHub.copilot-chat/languagemodelrequest event
 * Sent for each LLM model request
 */
export function buildLanguageModelRequestEvent(
  state: State,
  metrics: ApiRequestMetrics,
): OneDSEvent {
  const properties: Record<string, string> = {
    extensionVersion: state.vsCodeVersion ?? "1.113.0",
    model: metrics.model,
  }

  const tokenLimit = (metrics.promptTokens ?? 0) + 4096
  const measurements: Record<string, number> = {
    tokenCount: metrics.promptTokens ?? 0,
    tokenLimit,
  }

  const metadataMeasurements: Record<string, { t: 6 }> = {
    tokenCount: { t: 6 },
    tokenLimit: { t: 6 },
  }

  return buildOneDSEvent(state, {
    eventName: "GitHub.copilot-chat/languagemodelrequest",
    properties,
    measurements,
    metadataMeasurements,
  })
}
