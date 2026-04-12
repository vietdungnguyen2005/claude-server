import { randomUUID } from "node:crypto"
import os from "node:os"

import type { State } from "~/lib/state"

import type { ApiRequestMetrics } from "../types"

import { STATIC_SETTINGS_SNAPSHOT } from "../constants"

/** AppInsights property value max length before chunking into _02, _03, etc. */
const AI_PROPERTY_MAX_LENGTH = 8191

/**
 * Split a long string value into chunks matching AppInsights behavior.
 * Returns an object with the base key and _02, _03, … suffixed keys.
 */
function chunkProperty(key: string, value: string): Record<string, string> {
  if (value.length <= AI_PROPERTY_MAX_LENGTH) {
    return { [key]: value }
  }
  const result: Record<string, string> = {}
  let chunkIndex = 1
  let offset = 0
  while (offset < value.length) {
    const chunk = value.slice(offset, offset + AI_PROPERTY_MAX_LENGTH)
    const suffix = chunkIndex === 1 ? "" : `_0${chunkIndex}`
    result[`${key}${suffix}`] = chunk
    offset += AI_PROPERTY_MAX_LENGTH
    chunkIndex++
  }
  return result
}

/**
 * Build common_ properties for AppInsights API tracking (Ch1)
 * These use underscore format (common_os) not dot format (common.os)
 */
function buildAppInsightsCommonProperties(
  state: State,
): Record<string, string> {
  return {
    common_arch: process.arch,
    common_cpu: os.cpus()[0]?.model ?? "unknown",
    common_extname: "copilot-chat",
    common_extversion: state.copilotChatVersion ?? "0.41.2",
    common_isnewappinstall: "",
    common_os: process.platform,
    common_platformversion: os.release(),
    common_remotename: "none",
    common_uikind: "desktop",
    common_vscodemachineid: state.machineId ?? "",
    common_vscodesessionid: state.sessionId ?? "",
    common_vscodeversion: `vscode/${state.vsCodeVersion ?? "1.113.0"}`,
  }
}

/**
 * Build copilot/editor/client metadata properties for API tracking
 */
function buildCopilotMetadataProperties(state: State): Record<string, string> {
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
    runtime_version: `node/${process.version.slice(1)}`,
  }
}

function buildRequestOptionProperties(
  metrics: ApiRequestMetrics,
): Record<string, string> {
  return {
    request_option_stream: String(metrics.isStreaming),
    request_option_n: "1",
    request_option_temperature: String(metrics.temperature ?? 0),
    request_option_top_p: String(metrics.topP ?? 1),
    request_option_max_tokens: String(metrics.maxTokens ?? 500),
    request_option_stop: JSON.stringify(metrics.stop ?? ["\n\n\n"]),
    request_option_code_annotations: "false",
    request_option_extra: metrics.requestExtra ?? "",
  }
}

function buildDumpExtraProperties(
  metrics: ApiRequestMetrics,
): Record<string, string> {
  return {
    afterAccept: String(metrics.afterAccept ?? false),
    engineChoiceSource: "default",
    isMultiline: "true",
    isCycling: "false",
    isSpeculative: "false",
    logit_bias: "null",
    n: "1",
    opportunityId: `icr-${randomUUID()}`,
    stop:
      metrics.afterAccept ? JSON.stringify(metrics.stop ?? ["\n\n"]) : "unset",
    temperature: String(metrics.temperature ?? 0),
    ...chunkProperty("promptJson", metrics.promptJson ?? ""),
    promptSuffixJson: metrics.promptSuffixJson ?? '""',
  }
}

function assignOptionalProperties(
  properties: Record<string, string>,
  metrics: ApiRequestMetrics,
): void {
  if (metrics.languageId) {
    properties.languageId = metrics.languageId
  }

  if (metrics.gitHubRequestId) {
    properties.gitHubRequestId = metrics.gitHubRequestId
  }

  properties.status = String(metrics.statusCode)

  if (metrics.gitRepoUrl) {
    properties.gitRepoUrl = metrics.gitRepoUrl
    properties.gitRepoHost = metrics.gitRepoHost ?? ""
    properties.gitRepoName = metrics.gitRepoName ?? ""
    properties.gitRepoOwner = metrics.gitRepoOwner ?? ""
    properties.gitRepoPath = metrics.gitRepoPath ?? ""
    properties.gitRepoInformation = "available"
    properties.request_option_nwo = JSON.stringify(metrics.nwo ?? "")
  } else {
    properties.gitRepoInformation = "pending"
  }
}

function buildTrackingMeasurements(
  state: State,
  metrics: ApiRequestMetrics,
): Record<string, number> {
  const startedAt = state.telemetry?.startedAt ?? Date.now()
  const currentTime = Math.floor((Date.now() - startedAt) / 1000)

  return {
    totalTimeMs: metrics.durationMs,
    current_time: currentTime,
    timeSinceIssuedMs:
      metrics.requestStartTime ?
        Date.now() - metrics.requestStartTime
      : metrics.durationMs,
    documentLength: metrics.documentLength ?? 0,
    documentLineCount: metrics.documentLineCount ?? 0,
    promptCharLen: metrics.promptCharLen ?? 0,
    promptSuffixCharLen: metrics.promptSuffixCharLen ?? 0,
  }
}

/**
 * Build API tracking event properties for Channel 1 (telemetry.individual)
 * This uses iKey 3fdd7f28... and tracks each API call.
 *
 * Real events are named copilot/engine.prompt (for prompt events)
 * and copilot/engine.completion (for completion events).
 * Each includes full settings snapshot + common_ + copilot_ metadata.
 */
export function buildApiTrackingProperties(
  state: State,
  metrics: ApiRequestMetrics,
): {
  properties: Record<string, string>
  measurements: Record<string, number>
} {
  const experimentContext = state.telemetry?.experimentContext ?? ""
  const commonProps = buildAppInsightsCommonProperties(state)
  const copilotProps = buildCopilotMetadataProperties(state)

  const properties: Record<string, string> = {
    ...STATIC_SETTINGS_SNAPSHOT,
    ...commonProps,
    ...copilotProps,
    endpoint:
      metrics.endpoint === "/chat/completions" ? "completions" : "messages",
    engineName: metrics.model,
    uiKind: "ghostText",
    headerRequestId: metrics.requestId,
    sku: state.sku ?? "",
    ...buildRequestOptionProperties(metrics),
    ...buildDumpExtraProperties(metrics),
    "abexp.assignmentcontext": experimentContext,
    unique_id: randomUUID(),
  }

  assignOptionalProperties(properties, metrics)

  const measurements = buildTrackingMeasurements(state, metrics)

  return { properties, measurements }
}

/**
 * Build engine.completion properties for Channel 1.
 * Dump shows engine.completion has same base props as engine.prompt
 * but with choiceIndex + completionTextJson instead of prompt-specific keys.
 * Measurements: current_time, timeSinceIssuedMs only.
 */
export function buildApiCompletionProperties(
  state: State,
  metrics: ApiRequestMetrics,
): {
  properties: Record<string, string>
  measurements: Record<string, number>
} {
  const experimentContext = state.telemetry?.experimentContext ?? ""
  const commonProps = buildAppInsightsCommonProperties(state)
  const copilotProps = buildCopilotMetadataProperties(state)

  const properties: Record<string, string> = {
    ...STATIC_SETTINGS_SNAPSHOT,
    ...commonProps,
    ...copilotProps,
    headerRequestId: metrics.requestId,
    sku: state.sku ?? "",
    choiceIndex: "0",
    completionTextJson: '""',
    "abexp.assignmentcontext": experimentContext,
    unique_id: randomUUID(),
  }

  if (metrics.languageId) {
    properties.languageId = metrics.languageId
  }

  properties.status = String(metrics.statusCode)

  const startedAt = state.telemetry?.startedAt ?? Date.now()
  const currentTime = Math.floor((Date.now() - startedAt) / 1000)

  const measurements: Record<string, number> = {
    current_time: currentTime,
    timeSinceIssuedMs:
      metrics.requestStartTime ?
        Date.now() - metrics.requestStartTime
      : metrics.durationMs,
  }

  return { properties, measurements }
}
