import type { State } from "~/lib/state"

import type { OneDSEvent } from "../types"

import { buildOneDSEvent } from "../channels/channel3-oneds"

// Bug 4.3: Feature names from real dump — vscode.copilotchat.config.*, not copilot.myai.*
const FEATURES_TO_QUERY = [
  "vscode.copilotchat.config.chatPanel",
  "vscode.copilotchat.config.chatInput",
  "vscode.copilotchat.config.chatToolbar",
  "vscode.copilotchat.config.chatEditor",
  "vscode.copilotchat.config.chatSetup",
]

/**
 * Build GitHub.copilot-chat/query-expfeature event
 * Sent periodically as background experiment feature queries
 */
export function buildQueryExpFeatureEvent(
  state: State,
  feature?: string,
): OneDSEvent {
  const queriedFeature =
    feature
    ?? FEATURES_TO_QUERY[Math.floor(Math.random() * FEATURES_TO_QUERY.length)]

  return buildOneDSEvent(state, {
    eventName: "GitHub.copilot-chat/query-expfeature",
    properties: {
      "ABExp.queriedFeature": queriedFeature,
    },
  })
}

/**
 * Build a batch of query-expfeature events for periodic sending
 */
export function buildQueryExpFeatureBatch(
  state: State,
  count: number = 3,
): Array<OneDSEvent> {
  const events: Array<OneDSEvent> = []
  for (let i = 0; i < count; i++) {
    events.push(
      buildQueryExpFeatureEvent(
        state,
        FEATURES_TO_QUERY[i % FEATURES_TO_QUERY.length],
      ),
    )
  }
  return events
}
