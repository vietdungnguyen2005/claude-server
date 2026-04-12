import os from "node:os"

import type { State } from "~/lib/state"

import { ONEDS_SDK_VERSION, TELEMETRY_CLIENT_VERSION } from "./constants"

/**
 * Build common.* properties shared by ALL 1DS events
 */
export function buildCommonProperties(
  state: State,
): Record<string, string | boolean> {
  const ts = state.telemetry
  if (!ts) return {}

  const props: Record<string, string | boolean> = {
    "abexp.assignmentcontext": ts.experimentContext,
    "common.os": process.platform,
    "common.nodeArch": process.arch,
    "common.platformversion": os.release(),
    "common.telemetryclientversion": TELEMETRY_CLIENT_VERSION,
    "common.extname": "GitHub.copilot-chat",
    "common.extversion": state.copilotChatVersion ?? "0.41.2",
    "common.vscodemachineid": state.machineId ?? "",
    "common.vscodesessionid": state.sessionId ?? "",
    "common.vscodecommithash": ts.vscodeCommitHash,
    "common.sqmid": ts.sqmId,
    "common.devDeviceId": ts.devDeviceId,
    "common.vscodeversion": state.vsCodeVersion ?? "1.113.0",
    "common.vscodereleasedate": ts.vscodeReleaseDate,
    "common.isnewappinstall": false,
    "common.product": "desktop",
    "common.uikind": "desktop",
    "common.remotename": "none",
    version: `PostChannel=${ONEDS_SDK_VERSION.replace("1DS-Web-JS-", "")}`,
  }

  // Bug 2.19: Only include common.tid and common.sku when they have actual values
  // Early startup events (fetcherTelemetryProbe, fetcherTelemetry) fire before
  // token is available, so these fields should NOT be present
  if (state.trackingId) {
    props["common.tid"] = state.trackingId
  }
  if (state.sku) {
    props["common.sku"] = state.sku
  }

  return props
}
