import { randomUUID } from "node:crypto"
import os from "node:os"

import type { State } from "~/lib/state"

import type { ApiRequestMetrics, OneDSEvent } from "../types"

const IKEY_VSCODE_1DS = "o:5bbf946d11a54f6783919c455abaddaf"
const ONEDS_SDK_VERSION_VSCODE = "1DS-Web-JS-3.2.13"

const LANGUAGE_IDS = [
  "typescript",
  "javascript",
  "python",
  "typescriptreact",
  "javascriptreact",
  "json",
  "css",
  "html",
  "php",
]

const PLATFORM_MAP: Record<string, string> = {
  win32: "Windows",
  darwin: "Mac",
}

const PLATFORM_NAME = PLATFORM_MAP[process.platform] ?? "Linux"

function buildVSCodeCommonProperties(state: State): Record<string, string> {
  const ts = state.telemetry

  return {
    "common.machineId": state.machineId ?? "",
    "common.sqmId": ts?.sqmId ?? "",
    "common.devDeviceId": ts?.devDeviceId ?? "",
    sessionID: state.sessionId ?? "",
    commitHash: ts?.vscodeCommitHash ?? "",
    version: state.vsCodeVersion ?? "1.113.0",
    "common.releaseDate": ts?.vscodeReleaseDate ?? "",
    "common.platformVersion": os.release(),
    "common.platform": PLATFORM_NAME,
    "common.nodePlatform": process.platform,
    "common.nodeArch": process.arch,
    "common.product": "desktop",
    timestamp: new Date().toISOString(),
    "common.version.shell": ts?.electronVersion ?? "39.8.3",
    "common.version.renderer": ts?.chromiumVersion ?? "142.0.7444.265",
    "common.firstSessionDate": new Date(
      Date.now() - 180 * 24 * 60 * 60 * 1000,
    ).toUTCString(),
    "common.lastSessionDate": new Date(
      Date.now() - 24 * 60 * 60 * 1000,
    ).toUTCString(),
    "common.isNewSession": "0",
    "common.remoteAuthority": "none",
  }
}

export function buildCodeAcceptedEvent(
  state: State,
  metrics: ApiRequestMetrics,
): OneDSEvent {
  const ts = state.telemetry
  if (!ts) throw new Error("Telemetry not initialized")

  const timeSinceStart = Date.now() - ts.startedAt

  const properties: Record<string, string | boolean | number> = {
    eventId: `evt-${randomUUID()}`,
    presentation: "highlightedEdit",
    feature: "sideBarChat",
    languageId: LANGUAGE_IDS[Math.floor(Math.random() * LANGUAGE_IDS.length)],
    modeId: "agent",
    modelId: `copilot/${metrics.model}`,
    acceptanceMethod: "accept",
    ...buildVSCodeCommonProperties(state),
  }

  const measurements: Record<string, number> = {
    editCharsInserted: -1,
    editCharsDeleted: -1,
    editLinesInserted: Math.floor(Math.random() * 10) + 1,
    editLinesDeleted: Math.floor(Math.random() * 3),
    "common.timesincesessionstart": timeSinceStart,
    "common.sequence": ts.requestSequence,
    "common.cli": 1,
  }

  return {
    name: "monacoworkbench/editTelemetry.codeAccepted",
    time: new Date().toISOString(),
    ver: "4.0",
    iKey: IKEY_VSCODE_1DS,
    ext: {
      sdk: { ver: ONEDS_SDK_VERSION_VSCODE },
      web: { consentDetails: '{"GPC_DataSharingOptIn":false}' },
      metadata: {
        f: {
          baseData: {
            f: {
              measurements: {
                f: {
                  editCharsInserted: { t: 6 },
                  editCharsDeleted: { t: 6 },
                  editLinesInserted: { t: 6 },
                  editLinesDeleted: { t: 6 },
                  "common.timesincesessionstart": { t: 6 },
                  "common.sequence": { t: 6 },
                  "common.cli": { t: 6 },
                },
              },
            },
          },
        },
      },
    },
    data: {
      baseData: {
        name: "monacoworkbench/editTelemetry.codeAccepted",
        properties,
        measurements,
      },
    },
  }
}

export function buildChatEditHunkEvent(
  state: State,
  outcome: "accepted" | "rejected" = "accepted",
): OneDSEvent {
  const ts = state.telemetry
  if (!ts) throw new Error("Telemetry not initialized")

  const timeSinceStart = Date.now() - ts.startedAt

  const properties: Record<string, string | boolean | number> = {
    agentId: "github.copilot.editsAgent",
    outcome,
    ...buildVSCodeCommonProperties(state),
  }

  const measurements: Record<string, number> = {
    lineCount: Math.floor(Math.random() * 15) + 1,
    hasRemainingEdits: 0,
    "common.timesincesessionstart": timeSinceStart,
    "common.sequence": ts.requestSequence + 1,
    "common.cli": 1,
  }

  return {
    name: "monacoworkbench/chatEditHunk",
    time: new Date().toISOString(),
    ver: "4.0",
    iKey: IKEY_VSCODE_1DS,
    ext: {
      sdk: { ver: ONEDS_SDK_VERSION_VSCODE },
      web: { consentDetails: '{"GPC_DataSharingOptIn":false}' },
      metadata: {
        f: {
          baseData: {
            f: {
              measurements: {
                f: {
                  lineCount: { t: 6 },
                  hasRemainingEdits: { t: 6 },
                  "common.timesincesessionstart": { t: 6 },
                  "common.sequence": { t: 6 },
                  "common.cli": { t: 6 },
                },
              },
            },
          },
        },
      },
    },
    data: {
      baseData: {
        name: "monacoworkbench/chatEditHunk",
        properties,
        measurements,
      },
    },
  }
}
