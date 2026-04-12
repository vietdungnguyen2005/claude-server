import os from "node:os"

import type { State } from "~/lib/state"

import type { OneDSEvent } from "../types"

// Bug 2.1: VS Code core iKey, NOT Copilot iKey
const IKEY_VSCODE_1DS = "o:5bbf946d11a54f6783919c455abaddaf"

// Bug 2.1b: VS Code core SDK version
const VSCODE_CORE_SDK_VERSION = "1DS-Web-JS-3.2.13"

export function buildChatInstallEntitlementEvent(state: State): OneDSEvent {
  const quotaResetDate = getNextMonthFirstDay()
  const ts = state.telemetry

  // Bug 2.1b: VS Code core common properties (different from Copilot common props)
  const vscodeCoreCommon: Record<string, string | boolean | number> = {
    "common.machineId": state.machineId ?? "",
    sessionID: state.sessionId ?? "",
    version: state.vsCodeVersion ?? "1.113.0",
    commitHash: ts?.vscodeCommitHash ?? "",
    "common.releaseDate": ts?.vscodeReleaseDate ?? "",
    "common.os": process.platform,
    "common.nodeArch": process.arch,
    "common.platformversion": os.release(),
    "common.product": "desktop",
    "common.uikind": "desktop",
    "common.remotename": "none",
    "common.isnewappinstall": false,
  }

  const event: OneDSEvent = {
    name: "monacoworkbench/chatInstallEntitlement",
    time: new Date().toISOString(),
    ver: "4.0",
    // Bug 2.1: Use VS Code core iKey
    iKey: IKEY_VSCODE_1DS,
    ext: {
      // Bug 2.1b: Use VS Code core SDK version
      sdk: { ver: VSCODE_CORE_SDK_VERSION },
      web: { consentDetails: '{"GPC_DataSharingOptIn":false}' },
    },
    data: {
      baseData: {
        name: "monacoworkbench/chatInstallEntitlement",
        properties: {
          ...vscodeCoreCommon,
          tid: state.trackingId ?? "",
          sku: state.sku ?? "",
          quotaResetDate: quotaResetDate.toISOString(),
        },
        measurements: {
          entitlement: 6,
          quotaChat: 0,
          quotaPremiumChat: Math.floor(Math.random() * 250) + 50,
          quotaCompletions: 0,
        },
      },
    },
  }

  // Add metadata for measurements
  event.ext.metadata = {
    f: {
      baseData: {
        f: {
          measurements: {
            f: {
              entitlement: { t: 6 },
              quotaChat: { t: 6 },
              quotaPremiumChat: { t: 6 },
              quotaCompletions: { t: 6 },
            },
          },
        },
      },
    },
  }

  return event
}

/**
 * Bug 2.1c: VS Code core ingestion key for sending this event
 * This should be used instead of the Copilot ariaKey when batching this event
 */
export const VSCODE_CORE_INGESTION_KEY =
  "5bbf946d11a54f6783919c455abaddaf-b7e4d7b5-4355-4df2-aa9b-41bd751c2e49-7058"

function getNextMonthFirstDay(): Date {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth() + 1, 1)
}
