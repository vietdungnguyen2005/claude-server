import { randomUUID } from "node:crypto"
import os from "node:os"

import type { State } from "~/lib/state"

import type { AppInsightsEnvelope } from "../types"

import { IKEY_SETTINGS } from "../constants"
import { buildSettingsSnapshotProperties } from "../events/settings-snapshot"
import { buildEnvelope } from "./app-insights"

/**
 * Channel 2: copilot-telemetry.githubusercontent.com
 * - Sends 3 lifecycle events per batch: extension.activate, auth.new_login, auth.new_token
 * - Does NOT include ai.user.id or ai.application.ver (key difference from Channel 1)
 * - Properties include settings snapshot + common_ metadata + copilot_ metadata
 * - ~3 requests per session (startup + token refresh)
 */

/**
 * Build common/metadata properties specific to Channel 2 envelopes.
 * Uses underscore format (common_os) like Channel 1 API tracking,
 * but excludes copilot_trackingId and runtime_version.
 */
function buildCh2CommonProperties(state: State): Record<string, string> {
  const chatVersion = state.copilotChatVersion ?? "0.41.2"
  const vsCodeVersion = state.vsCodeVersion ?? "1.113.0"

  return {
    copilot_build: "1",
    copilot_buildType: "prod",
    copilot_version: `copilot/${chatVersion}`,
    client_deviceid: state.telemetry?.devDeviceId ?? "",
    client_machineid: state.machineId ?? "",
    client_sessionid: state.sessionId ?? "",
    editor_plugin_version: `copilot-chat/${chatVersion}`,
    editor_version: `vscode/${vsCodeVersion}`,
    common_arch: process.arch,
    common_cpu: os.cpus()[0]?.model ?? "unknown",
    common_extname: "copilot-chat",
    common_extversion: chatVersion,
    common_isnewappinstall: "",
    common_os: process.platform,
    common_platformversion: os.release(),
    common_remotename: "none",
    common_uikind: "desktop",
    common_vscodemachineid: state.machineId ?? "",
    common_vscodesessionid: state.sessionId ?? "",
    common_vscodeversion: `vscode/${vsCodeVersion}`,
  }
}

/**
 * Build auth.new_token measurements from token expiry data.
 */
function buildTokenMeasurements(state: State): Record<string, number> {
  const now = Math.floor(Date.now() / 1000)
  const expiresAt = state.tokenExpiresAt ?? now + 1800
  // adjusted_expires_at is typically expires_at - 240 (4 min early refresh)
  const adjustedExpiresAt = expiresAt - 240

  return {
    timeSinceIssuedMs: 1,
    adjusted_expires_at: adjustedExpiresAt,
    expires_at: expiresAt,
    current_time: now,
  }
}

/**
 * Create lifecycle event envelopes for Channel 2.
 * Dump shows exactly 3 envelopes per batch:
 *   1. GitHub.copilot-chat/extension.activate
 *   2. GitHub.copilot-chat/auth.new_login
 *   3. GitHub.copilot-chat/auth.new_token
 */
export function createCh2SettingsEnvelopes(
  state: State,
): Array<AppInsightsEnvelope> {
  const settingsProps = buildSettingsSnapshotProperties(state)
  // Ch2 does NOT include sku (only Ch1 API tracking does)
  delete settingsProps.sku

  const commonProps = buildCh2CommonProperties(state)

  const events: Array<{
    name: string
    measurements: Record<string, number>
  }> = [
    {
      name: "GitHub.copilot-chat/extension.activate",
      measurements: { timeSinceIssuedMs: 1 },
    },
    {
      name: "GitHub.copilot-chat/auth.new_login",
      measurements: { timeSinceIssuedMs: 1 },
    },
    {
      name: "GitHub.copilot-chat/auth.new_token",
      measurements: buildTokenMeasurements(state),
    },
  ]

  return events.map((event) =>
    buildEnvelope(state, {
      iKey: IKEY_SETTINGS,
      eventName: event.name,
      properties: {
        ...settingsProps,
        ...commonProps,
        unique_id: randomUUID(),
      },
      measurements: event.measurements,
      includeUserId: false, // KEY DIFFERENCE from Channel 1
    }),
  )
}
