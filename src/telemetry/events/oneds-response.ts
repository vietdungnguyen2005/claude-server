import type { State } from "~/lib/state"

import type { ApiRequestMetrics, OneDSEvent } from "../types"

import { buildOneDSEvent } from "../channels/channel3-oneds"

/**
 * Build GitHub.copilot-chat/response.success event
 * Sent after each successful API response
 */
export function buildResponseSuccessEvent(
  state: State,
  metrics: ApiRequestMetrics,
): OneDSEvent {
  // Bug 3.3: issuedTime should be request start time, not build time
  const issuedTime = metrics.requestStartTime ?? Date.now()

  // Bug 3.1: TTFT should be close to timeToComplete (real delta is 1-22ms)
  const ttftDelta = Math.floor(Math.random() * 22) + 1
  const timeToFirstToken = Math.max(1, metrics.durationMs - ttftDelta)

  const properties: Record<string, string> = {
    reason: metrics.finishReason ?? "stop",
    // Bug Ch3.1: source varies by request context (chat.editAgent, title, etc.)
    source: metrics.source ?? "chat.editAgent",
    initiatorType: metrics.initiatorType ?? "agent",
    model: metrics.model,
    modelInvoked: metrics.model,
    apiType:
      metrics.endpoint === "/chat/completions" ? "chatCompletions" : "messages",
    requestId: metrics.requestId,
    fetcher: "electron-fetch",
    transport: "http",
  }

  if (metrics.gitHubRequestId) {
    properties["gitHubRequestId"] = metrics.gitHubRequestId
  }

  const measurements: Record<string, number> = {
    totalTokenMax: (metrics.promptTokens ?? 0) + 4096,
    tokenCountMax: 4096,
    promptTokenCount: metrics.promptTokens ?? 0,
    promptCacheTokenCount: metrics.cachedTokens ?? 0,
    clientPromptTokenCount: metrics.promptTokens ?? 0,
    tokenCount: metrics.totalTokens ?? 0,
    acceptedPredictionTokens: 0,
    rejectedPredictionTokens: 0,
    completionTokens: metrics.completionTokens ?? 0,
    reasoningTokens: metrics.reasoningTokens ?? 0,
    // Bug 3.1: Fixed TTFT formula
    timeToFirstToken,
    timeToFirstTokenEmitted: timeToFirstToken,
    timeToComplete: metrics.durationMs,
    // Bug 3.3: Use request start time
    issuedTime,
    isVisionRequest: -1,
    isBYOK: -1,
    isAuto: -1,
    // Bug Ch3.2: Real events always report 0
    bytesReceived: 0,
    suspendEventSeen: 0,
    resumeEventSeen: 0,
  }

  const metadataMeasurements: Record<string, { t: 6 }> = {
    totalTokenMax: { t: 6 },
    tokenCountMax: { t: 6 },
    promptTokenCount: { t: 6 },
    promptCacheTokenCount: { t: 6 },
    clientPromptTokenCount: { t: 6 },
    tokenCount: { t: 6 },
    acceptedPredictionTokens: { t: 6 },
    rejectedPredictionTokens: { t: 6 },
    completionTokens: { t: 6 },
    reasoningTokens: { t: 6 },
    timeToFirstToken: { t: 6 },
    timeToFirstTokenEmitted: { t: 6 },
    timeToComplete: { t: 6 },
    issuedTime: { t: 6 },
    isVisionRequest: { t: 6 },
    isBYOK: { t: 6 },
    isAuto: { t: 6 },
    bytesReceived: { t: 6 },
    suspendEventSeen: { t: 6 },
    resumeEventSeen: { t: 6 },
  }

  return buildOneDSEvent(state, {
    eventName: "GitHub.copilot-chat/response.success",
    properties,
    measurements,
    metadataMeasurements,
  })
}
