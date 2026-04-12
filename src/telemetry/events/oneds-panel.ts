import type { State } from "~/lib/state"

import type { ApiRequestMetrics, OneDSEvent } from "../types"

import { buildOneDSEvent } from "../channels/channel3-oneds"

/**
 * Build GitHub.copilot-chat/panel.request event
 * Sent for each chat turn
 */
export function buildPanelRequestEvent(
  state: State,
  metrics: ApiRequestMetrics,
): OneDSEvent {
  // Bug 3.1: TTFT should be close to timeToComplete (real delta is 1-22ms)
  const ttftDelta = Math.floor(Math.random() * 22) + 1
  const timeToFirstToken = Math.max(1, metrics.durationMs - ttftDelta)

  const properties: Record<string, string> = {
    command: "editAgent",
    contextTypes: "none",
    promptTypes: "",
    // Bug 2.2: Use conversation ID from metrics instead of random UUID
    conversationId: metrics.conversationId ?? "",
    requestId: metrics.requestId,
    // Bug 2.4: responseId should be different from requestId
    responseId: metrics.responseId ?? metrics.requestId,
    responseType:
      metrics.statusCode >= 200 && metrics.statusCode < 400 ?
        "success"
      : "error",
    // Bug 4.1: Use actual language ID from metrics
    languageId: metrics.languageId ?? "plaintext",
    codeBlocks: "",
    model: metrics.model,
    apiType:
      metrics.endpoint === "/chat/completions" ? "chatCompletions" : "messages",
    isParticipantDetected: "false",
    toolCounts: "{}",
    mode: "agent",
    vscodeRequestId: `request_${metrics.requestId}`,
    slashCommand: "",
  }

  const measurements: Record<string, number> = {
    // Bug 2.3: Use actual turn/round from metrics
    turn: metrics.turn ?? 1,
    round: metrics.round ?? 0,
    textBlocks: 1,
    links: 0,
    maybeOffTopic: 0,
    messageTokenCount: metrics.promptTokens ?? 0,
    promptTokenCount: metrics.promptTokens ?? 0,
    userPromptCount: 1,
    responseTokenCount: metrics.completionTokens ?? 0,
    timeToRequest: Math.floor(Math.random() * 300) + 100,
    // Bug 3.1: Fixed TTFT formula
    timeToFirstToken,
    timeToComplete: metrics.durationMs,
    codeGenInstructionsCount: 0,
    codeGenInstructionsLength: 0,
    codeGenInstructionsFilteredCount: 0,
    codeGenInstructionFileCount: 0,
    codeGenInstructionSettingsCount: 0,
    numToolCalls: 0,
    // Bug 4.7: Use actual available tool count from metrics
    availableToolCount: metrics.availableToolCount ?? 0,
    toolTokenCount: 0,
    summarizationEnabled: 1,
    isBYOK: -1,
    isAuto: -1,
  }

  const metadataMeasurements: Record<string, { t: 6 }> = {
    turn: { t: 6 },
    round: { t: 6 },
    textBlocks: { t: 6 },
    links: { t: 6 },
    maybeOffTopic: { t: 6 },
    messageTokenCount: { t: 6 },
    promptTokenCount: { t: 6 },
    userPromptCount: { t: 6 },
    responseTokenCount: { t: 6 },
    timeToRequest: { t: 6 },
    timeToFirstToken: { t: 6 },
    timeToComplete: { t: 6 },
    codeGenInstructionsCount: { t: 6 },
    codeGenInstructionsLength: { t: 6 },
    codeGenInstructionsFilteredCount: { t: 6 },
    codeGenInstructionFileCount: { t: 6 },
    codeGenInstructionSettingsCount: { t: 6 },
    numToolCalls: { t: 6 },
    availableToolCount: { t: 6 },
    toolTokenCount: { t: 6 },
    summarizationEnabled: { t: 6 },
    isBYOK: { t: 6 },
    isAuto: { t: 6 },
  }

  return buildOneDSEvent(state, {
    eventName: "GitHub.copilot-chat/panel.request",
    properties,
    measurements,
    metadataMeasurements,
  })
}
