import { randomUUID } from "node:crypto"

import type { State } from "~/lib/state"

import type { OneDSEvent } from "../types"

import { buildOneDSEvent } from "../channels/channel3-oneds"
import { FETCHER_TELEMETRY_CLIENT_VERSION } from "../constants"

/**
 * Build GitHub.copilot-chat/fetcherTelemetryProbe event
 * Sent at startup to probe connectivity
 */
export function buildFetcherTelemetryProbeEvent(state: State): OneDSEvent {
  return buildOneDSEvent(state, {
    eventName: "GitHub.copilot-chat/fetcherTelemetryProbe",
    properties: {
      "common.telemetryclientversion": FETCHER_TELEMETRY_CLIENT_VERSION,
    },
  })
}

/**
 * Build GitHub.copilot-chat/fetcherTelemetry event
 * Sent at startup after the probe completes
 */
export function buildFetcherTelemetryEvent(state: State): OneDSEvent {
  return buildOneDSEvent(state, {
    eventName: "GitHub.copilot-chat/fetcherTelemetry",
    properties: {
      "common.telemetryclientversion": FETCHER_TELEMETRY_CLIENT_VERSION,
      requestGroupId: randomUUID(),
      clientLibrary: "electron-fetch",
      extensionKind: "local",
      remoteName: "none",
      electronfetch: "Status: 200",
      nodefetch: "Status: 200",
      nodehttp: "Status: 200",
    },
  })
}
