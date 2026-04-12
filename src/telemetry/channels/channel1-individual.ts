import { randomUUID } from "node:crypto"
import os from "node:os"

import type { State } from "~/lib/state"

import type { ApiRequestMetrics, AppInsightsEnvelope } from "../types"

import { IKEY_API_TRACKING, IKEY_SETTINGS } from "../constants"
import {
  buildApiTrackingProperties,
  buildApiCompletionProperties,
} from "../events/api-tracking"
import { buildSettingsSnapshotProperties } from "../events/settings-snapshot"
import { buildEnvelope } from "./app-insights"

/**
 * Channel 1: telemetry.individual.githubcopilot.com
 * - Lifecycle events (iKey: 7d7048df) — auth.new_login, auth.new_token at startup + token refresh
 * - API tracking (iKey: 3fdd7f28) — after each API call
 * Both include ai.user.id = tracking_id
 *
 * ALL iKey=7d7048df events embed settings snapshot + common properties.
 * There is NO separate "settingsSnapshot" event — settings are common props on every event.
 */

/**
 * Build common/metadata properties for Channel 1 iKey=7d7048df events.
 * Same as Channel 2 common properties, plus copilot_trackingId.
 */
export function buildCh1CommonProperties(state: State): Record<string, string> {
  const chatVersion = state.copilotChatVersion ?? "0.41.2"
  const vsCodeVersion = state.vsCodeVersion ?? "1.113.0"

  return {
    copilot_build: "1",
    copilot_buildType: "prod",
    copilot_trackingId: state.trackingId ?? "",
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
 * Build auth.new_token measurements from token expiry data (same as Ch2).
 */
function buildTokenMeasurements(state: State): Record<string, number> {
  const now = Math.floor(Date.now() / 1000)
  const expiresAt = state.tokenExpiresAt ?? now + 1800
  const adjustedExpiresAt = expiresAt - 240

  return {
    timeSinceIssuedMs: 1,
    adjusted_expires_at: adjustedExpiresAt,
    expires_at: expiresAt,
    current_time: now,
  }
}

/**
 * Create lifecycle event envelopes for Channel 1.
 * Dump shows: auth.new_login + auth.new_token (NO extension.activate on Ch1).
 * Each envelope includes settings snapshot + common properties.
 */
export function createCh1SettingsEnvelopes(
  state: State,
): Array<AppInsightsEnvelope> {
  const settingsProps = buildSettingsSnapshotProperties(state)
  const commonProps = buildCh1CommonProperties(state)

  const events: Array<{
    name: string
    measurements: Record<string, number>
  }> = [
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
      includeUserId: true,
    }),
  )
}

/**
 * Create API tracking envelope for Channel 1
 */
export function createCh1ApiTrackingEnvelope(
  state: State,
  metrics: ApiRequestMetrics,
): AppInsightsEnvelope {
  const { properties, measurements } = buildApiTrackingProperties(
    state,
    metrics,
  )
  return buildEnvelope(state, {
    iKey: IKEY_API_TRACKING,
    eventName: "copilot/engine.prompt",
    properties,
    measurements,
    includeUserId: true,
  })
}

/**
 * Create API completion envelope for Channel 1
 * Paired with engine.prompt — dump shows 70 engine.completion events
 */
export function createCh1ApiCompletionEnvelope(
  state: State,
  metrics: ApiRequestMetrics,
): AppInsightsEnvelope {
  const { properties, measurements } = buildApiCompletionProperties(
    state,
    metrics,
  )
  return buildEnvelope(state, {
    iKey: IKEY_API_TRACKING,
    eventName: "copilot/engine.completion",
    properties,
    measurements,
    includeUserId: true,
  })
}
