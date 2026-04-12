import { randomUUID } from "node:crypto"
import { hostname } from "node:os"
import os from "node:os"

import type { State } from "~/lib/state"

import type { ApiRequestMetrics, AppInsightsEnvelope } from "../types"

import {
  AI_SDK_VERSION,
  IKEY_API_TRACKING,
  IKEY_SETTINGS,
  STATIC_SETTINGS_SNAPSHOT,
} from "../constants"

const LANGUAGE_IDS = [
  "typescript",
  "javascript",
  "python",
  "typescriptreact",
  "javascriptreact",
  "json",
  "markdown",
  "css",
  "html",
]

const ENGINE_NAMES = ["gpt-41-copilot", "gpt-4o-copilot", "copilot-codex"]

const DOC_LENGTH_RANGE = { min: 500, max: 25000 }
const DOC_LINES_RANGE = { min: 20, max: 600 }
const COMP_CHAR_LEN_RANGE = { min: 10, max: 200 }

function randomInRange(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function getOsName(): string {
  if (process.platform === "win32") return "Windows_NT"
  if (process.platform === "darwin") return "Darwin"
  return "Linux"
}

export interface GhostTextContext {
  opportunityId: string
  headerRequestId: string
  clientCompletionId: string
  languageId: string
  engineName: string
  documentLength: number
  documentLineCount: number
  compCharLen: number
  numLines: number
  promptCharLen: number
  timeToProduceMs: number
  issuedTimestamp: number
  displayedTimestamp: number
  stop: string
  maxTokens: string
}

export function createGhostTextContext(
  metrics: ApiRequestMetrics,
): GhostTextContext {
  const timeToProduceMs = metrics.durationMs * (0.7 + Math.random() * 0.25)

  // Dump2: maxTokens=500 (numLines>=3), maxTokens=40 (numLines=2), maxTokens=20 (numLines=1, stop=["\\n\\n"])
  const r = Math.random()
  let numLines: number
  let maxTokens: string
  let stop: string
  if (r < 0.33) {
    numLines = 1
    maxTokens = "20"
    stop = `["\\n\\n"]`
  } else if (r < 0.55) {
    numLines = 2
    maxTokens = "40"
    stop = "unset"
  } else {
    numLines = randomInRange(3, 5)
    maxTokens = "500"
    stop = "unset"
  }

  return {
    opportunityId: `icr-${randomUUID()}`,
    headerRequestId: randomUUID(),
    clientCompletionId: randomUUID(),
    languageId: LANGUAGE_IDS[Math.floor(Math.random() * LANGUAGE_IDS.length)],
    engineName: ENGINE_NAMES[Math.floor(Math.random() * ENGINE_NAMES.length)],
    documentLength: randomInRange(DOC_LENGTH_RANGE.min, DOC_LENGTH_RANGE.max),
    documentLineCount: randomInRange(DOC_LINES_RANGE.min, DOC_LINES_RANGE.max),
    compCharLen: randomInRange(
      COMP_CHAR_LEN_RANGE.min,
      COMP_CHAR_LEN_RANGE.max,
    ),
    numLines,
    promptCharLen: randomInRange(2000, 15000),
    timeToProduceMs,
    issuedTimestamp: Date.now(),
    displayedTimestamp: Date.now(),
    stop,
    maxTokens,
  }
}

// ============================================
// Shared helpers
// ============================================

function buildBaseTags(state: State): Record<string, string> {
  const osName = getOsName()
  return {
    "ai.application.ver": "unknown",
    "ai.device.id": "",
    "ai.cloud.roleInstance": hostname(),
    "ai.device.osVersion": `${osName} ${os.release()}`,
    "ai.cloud.role": "Web",
    "ai.device.osArchitecture": process.arch,
    "ai.device.osPlatform": process.platform,
    "ai.internal.sdkVersion": AI_SDK_VERSION,
    "ai.session.id": state.sessionId ?? "",
    "ai.user.id": state.trackingId ?? "",
  }
}

function buildBaseSettingsProperties(state: State): Record<string, string> {
  return {
    ...STATIC_SETTINGS_SNAPSHOT,
    common_os: process.platform,
    common_platformversion: os.release(),
    common_arch: process.arch,
    common_cpu: os.cpus()[0]?.model ?? "unknown",
    common_vscodemachineid: state.machineId ?? "",
    common_vscodesessionid: state.sessionId ?? "",
    client_deviceid: state.telemetry?.devDeviceId ?? "",
    common_uikind: "desktop",
    common_remotename: "none",
    common_isnewappinstall: "",
  }
}

function buildCopilotMetadata(state: State): Record<string, string> {
  const copilotChatVersion = state.copilotChatVersion ?? "0.41.2"
  return {
    copilot_build: "1",
    copilot_buildType: "prod",
    editor_version: `vscode/${state.vsCodeVersion ?? "1.113.0"}`,
    editor_plugin_version: `copilot-chat/${copilotChatVersion}`,
    client_machineid: state.machineId ?? "",
    client_sessionid: state.sessionId ?? "",
    copilot_version: `copilot/${copilotChatVersion}`,
    runtime_version: "node/22.22.1",
    common_extname: "copilot-chat",
    common_extversion: copilotChatVersion,
    common_vscodeversion: `vscode/${state.vsCodeVersion ?? "1.113.0"}`,
    copilot_trackingId: state.trackingId ?? "",
    sku: state.sku ?? "",
    unique_id: randomUUID(),
    "abexp.assignmentcontext": state.telemetry?.experimentContext ?? "",
  }
}

/** Full lifecycle properties — shared by most ghost text events (NOT cursor/block keys) */
function buildFullProperties(
  state: State,
  ctx: GhostTextContext,
): Record<string, string> {
  return {
    headerRequestId: ctx.headerRequestId,
    opportunityId: ctx.opportunityId,
    languageId: ctx.languageId,
    afterAccept: Math.random() > 0.5 ? "true" : "false",
    isSpeculative: Math.random() > 0.3 ? "true" : "false",
    gitRepoInformation: Math.random() > 0.3 ? "available" : "pending",
    engineName: ctx.engineName,
    engineChoiceSource: "default",
    isMultiline: ctx.numLines > 1 ? "true" : "false",
    isCycling: "false",
    ...buildCopilotMetadata(state),
    ...buildBaseSettingsProperties(state),
  }
}

function buildModelParams(ctx: GhostTextContext): Record<string, string> {
  return {
    endpoint: "completions",
    uiKind: "ghostText",
    temperature: "0",
    n: "1",
    stop: ctx.stop,
    logit_bias: "unset",
  }
}

function buildRequestOptionParams(
  ctx: GhostTextContext,
): Record<string, string> {
  return {
    request_option_max_tokens: `"${ctx.maxTokens}"`,
    request_option_temperature: '"0"',
    request_option_top_p: '"1"',
    request_option_n: '"1"',
    request_option_stop: `"${ctx.stop}"`,
    request_option_stream: '"true"',
    request_option_extra: JSON.stringify({
      language: ctx.languageId,
      next_indent: 0,
      prompt_tokens: Math.floor(ctx.promptCharLen / 4),
      suffix_tokens: 0,
      trim_by_indentation: true,
    }),
    request_option_code_annotations: '"unset"',
  }
}

function currentTimeSeconds(state: State): number {
  return Math.floor(
    (Date.now() - (state.telemetry?.startedAt ?? Date.now())) / 1000,
  )
}

const IKEY_CLEAN = IKEY_SETTINGS.replaceAll("-", "")
const EVENT_ENVELOPE_NAME = `Microsoft.ApplicationInsights.${IKEY_CLEAN}.Event`
const IKEY_ENHANCED_CLEAN = IKEY_API_TRACKING.replaceAll("-", "")
const ENHANCED_ENVELOPE_NAME = `Microsoft.ApplicationInsights.${IKEY_ENHANCED_CLEAN}.Event`

interface EnvelopeData {
  properties: Record<string, string>
  measurements: Record<string, number>
  iKey?: string
  envelopeName?: string
}

function buildEnvelope(
  state: State,
  eventName: string,
  data: EnvelopeData,
): AppInsightsEnvelope {
  return {
    ver: 1,
    name: data.envelopeName ?? EVENT_ENVELOPE_NAME,
    time: new Date().toISOString(),
    sampleRate: 100,
    iKey: data.iKey ?? IKEY_SETTINGS,
    tags: buildBaseTags(state),
    data: {
      baseType: "EventData",
      baseData: {
        ver: 2,
        name: eventName,
        properties: data.properties,
        measurements: data.measurements,
      },
    },
  }
}

// ============================================
// Ghost text lifecycle events
// ============================================

/** copilot/ghostText.issued — fires when completion request is created */
export function buildGhostTextIssuedEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  return buildEnvelope(state, "copilot/ghostText.issued", {
    properties: {
      ...buildFullProperties(state, ctx),
      beforeCursorWhitespace: Math.random() > 0.7 ? "true" : "false",
      afterCursorWhitespace: Math.random() > 0.3 ? "true" : "false",
      neighborSource: "[]",
      blockMode: "server",
      promptMetadata: "{}",
      contextProviders: "[]",
    },
    measurements: {
      documentLength: ctx.documentLength,
      documentLineCount: ctx.documentLineCount,
      promptCharLen: ctx.promptCharLen,
      promptSuffixCharLen: 0,
      promptEndPos: ctx.documentLength - randomInRange(0, 5),
      promptComputeTimeMs: 5 + Math.random() * 15,
      timeSinceIssuedMs: Date.now() - ctx.issuedTimestamp,
      current_time: currentTimeSeconds(state),
    },
  })
}

/** copilot/ghostText.shown — suggestion displayed to user */
export function buildGhostTextShownEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  const timeSinceIssuedMs = Date.now() - ctx.issuedTimestamp

  return buildEnvelope(state, "copilot/ghostText.shown", {
    properties: {
      ...buildFullProperties(state, ctx),
      ...buildModelParams(ctx),
      choiceIndex: "0",
      clientCompletionId: ctx.clientCompletionId,
      reason: Math.random() > 0.3 ? "speculative" : "auto",
    },
    measurements: {
      documentLength: ctx.documentLength,
      documentLineCount: ctx.documentLineCount,
      foundOffset: 0,
      compCharLen: ctx.compCharLen,
      numLines: ctx.numLines,
      timeToProduceMs: ctx.timeToProduceMs,
      timeSinceIssuedMs,
      timeSinceDisplayedMs: 0.004 + Math.random() * 0.01,
      current_time: currentTimeSeconds(state),
    },
  })
}

/** copilot/ghostText.accepted — user accepted the suggestion */
export function buildGhostTextAcceptedEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  const now = Date.now()

  return buildEnvelope(state, "copilot/ghostText.accepted", {
    properties: {
      ...buildFullProperties(state, ctx),
      ...buildModelParams(ctx),
      choiceIndex: "0",
      clientCompletionId: ctx.clientCompletionId,
      reason: "typingAsSuggested",
      compType: "full",
    },
    measurements: {
      documentLength: ctx.documentLength + randomInRange(-20, 20),
      documentLineCount: ctx.documentLineCount + randomInRange(-2, 2),
      foundOffset: 0,
      compCharLen: ctx.compCharLen,
      numLines: ctx.numLines,
      timeToProduceMs: ctx.timeToProduceMs * (0.01 + Math.random() * 0.05),
      timeSinceIssuedMs: now - ctx.issuedTimestamp,
      timeSinceDisplayedMs: now - ctx.displayedTimestamp,
      current_time: currentTimeSeconds(state),
    },
  })
}

/** copilot/ghostText.rejected — user dismissed the suggestion */
export function buildGhostTextRejectedEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  const now = Date.now()

  return buildEnvelope(state, "copilot/ghostText.rejected", {
    properties: {
      ...buildFullProperties(state, ctx),
      ...buildModelParams(ctx),
      choiceIndex: "0",
      clientCompletionId: ctx.clientCompletionId,
      reason: "speculative",
    },
    measurements: {
      documentLength: ctx.documentLength + randomInRange(-50, 50),
      documentLineCount: ctx.documentLineCount + randomInRange(-3, 3),
      foundOffset: 0,
      compCharLen: ctx.compCharLen,
      numLines: ctx.numLines,
      timeToProduceMs: ctx.timeToProduceMs * (0.5 + Math.random() * 0.5),
      timeSinceIssuedMs: now - ctx.issuedTimestamp,
      timeSinceDisplayedMs: now - ctx.displayedTimestamp,
      current_time: currentTimeSeconds(state),
    },
  })
}

/** copilot/ghostText.canceled — user kept typing, cancels pending suggestion */
export function buildGhostTextCanceledEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  return buildEnvelope(state, "copilot/ghostText.canceled", {
    properties: {
      ...buildFullProperties(state, ctx),
      clientCompletionId: ctx.clientCompletionId,
      reason: "speculative",
      cancelledNetworkRequest: "false",
    },
    measurements: {
      documentLength: ctx.documentLength + randomInRange(-30, 30),
      documentLineCount: ctx.documentLineCount + randomInRange(-2, 2),
      foundOffset: 1,
      timeSinceIssuedMs: Date.now() - ctx.issuedTimestamp,
      current_time: currentTimeSeconds(state),
    },
  })
}

/** copilot/ghostText.abortedBeforeIssued — request aborted before sending */
export function buildGhostTextAbortedEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  return buildEnvelope(state, "copilot/ghostText.abortedBeforeIssued", {
    properties: {
      ...buildBaseSettingsProperties(state),
      ...buildCopilotMetadata(state),
      headerRequestId: ctx.headerRequestId,
      opportunityId: ctx.opportunityId,
      reason: "speculative",
    },
    measurements: {
      timeSinceIssuedMs: 0,
    },
  })
}

/** copilot/ghostText.empty — completion returned nothing */
export function buildGhostTextEmptyEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  return buildEnvelope(state, "copilot/ghostText.empty", {
    properties: {
      ...buildBaseSettingsProperties(state),
      ...buildCopilotMetadata(state),
      headerRequestId: ctx.headerRequestId,
      opportunityId: ctx.opportunityId,
      reason: "received no results from async completions",
    },
    measurements: {
      timeSinceIssuedMs: 0,
    },
  })
}

/** copilot/ghostText.produced — suggestion ready to display */
export function buildGhostTextProducedEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  return buildEnvelope(state, "copilot/ghostText.produced", {
    properties: {
      ...buildBaseSettingsProperties(state),
      ...buildCopilotMetadata(state),
      headerRequestId: ctx.headerRequestId,
      opportunityId: ctx.opportunityId,
      clientCompletionId: ctx.clientCompletionId,
      reason: "async",
      performanceMetrics: "{}",
    },
    measurements: {
      timeToProduceMs: ctx.timeToProduceMs,
      foundOffset: 0,
      timeSinceIssuedMs: Date.now() - ctx.issuedTimestamp,
    },
  })
}

/** copilot/ghostText.performance — timing metrics for completion */
export function buildGhostTextPerformanceEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  return buildEnvelope(state, "copilot/ghostText.performance", {
    properties: {
      ...buildFullProperties(state, ctx),
      ...buildModelParams(ctx),
    },
    measurements: {
      documentLength: ctx.documentLength,
      documentLineCount: ctx.documentLineCount,
      completionCharLen: ctx.compCharLen + randomInRange(-5, 5),
      requestTimeMs: ctx.timeToProduceMs,
      processingTimeMs: 0,
      deltaMs: ctx.timeToProduceMs,
      timeSinceIssuedMs: Date.now() - ctx.issuedTimestamp,
      current_time: currentTimeSeconds(state),
    },
  })
}

// ============================================
// Request lifecycle events
// ============================================

/** copilot/request.sent — fires when HTTP request leaves */
export function buildRequestSentEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  return buildEnvelope(state, "copilot/request.sent", {
    properties: {
      ...buildFullProperties(state, ctx),
      ...buildModelParams(ctx),
      ...buildRequestOptionParams(ctx),
    },
    measurements: {
      documentLength: ctx.documentLength,
      documentLineCount: ctx.documentLineCount,
      promptCharLen: ctx.promptCharLen,
      promptSuffixCharLen: 0,
      timeSinceIssuedMs: Date.now() - ctx.issuedTimestamp,
      current_time: currentTimeSeconds(state),
    },
  })
}

/** copilot/request.response — fires when HTTP response arrives */
export function buildRequestResponseEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  return buildEnvelope(state, "copilot/request.response", {
    properties: {
      ...buildFullProperties(state, ctx),
      ...buildModelParams(ctx),
      ...buildRequestOptionParams(ctx),
      status: "200",
    },
    measurements: {
      documentLength: ctx.documentLength,
      documentLineCount: ctx.documentLineCount,
      promptCharLen: ctx.promptCharLen,
      promptSuffixCharLen: 0,
      totalTimeMs: ctx.timeToProduceMs,
      timeSinceIssuedMs: Date.now() - ctx.issuedTimestamp,
      current_time: currentTimeSeconds(state),
    },
  })
}

/** copilot/request.cancel — fires when request is cancelled */
export function buildRequestCancelEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  return buildEnvelope(state, "copilot/request.cancel", {
    properties: {
      ...buildFullProperties(state, ctx),
      ...buildModelParams(ctx),
      ...buildRequestOptionParams(ctx),
    },
    measurements: {
      documentLength: ctx.documentLength,
      documentLineCount: ctx.documentLineCount,
      promptCharLen: ctx.promptCharLen,
      promptSuffixCharLen: 0,
      timeSinceIssuedMs: Date.now() - ctx.issuedTimestamp,
      current_time: currentTimeSeconds(state),
    },
  })
}

/** copilot/networking.cancelRequest — network cancellation */
export function buildNetworkingCancelEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  return buildEnvelope(state, "copilot/networking.cancelRequest", {
    properties: {
      ...buildBaseSettingsProperties(state),
      ...buildCopilotMetadata(state),
      headerRequestId: ctx.headerRequestId,
    },
    measurements: {
      timeSinceIssuedMs: Date.now() - ctx.issuedTimestamp,
      current_time: currentTimeSeconds(state),
    },
  })
}

// ============================================
// stillInCode persistence (15s, 30s, 120s, 300s, 600s checkpoints)
// ============================================

const STILL_IN_CODE_TIMEOUTS = [15_000, 30_000, 120_000, 300_000, 600_000]

export function buildStillInCodeEnvelope(
  state: State,
  ctx: GhostTextContext,
  timeoutSec: number,
): AppInsightsEnvelope {
  const now = Date.now()
  const insertionOffset = ctx.documentLength + randomInRange(-5, 5)
  const stillHeuristic = Math.random() > 0.2 ? 1 : 0

  return buildEnvelope(state, "copilot/ghostText.stillInCode", {
    properties: {
      ...buildFullProperties(state, ctx),
      ...buildModelParams(ctx),
      choiceIndex: "0",
      clientCompletionId: ctx.clientCompletionId,
      compType: "full",
      reason: "speculative",
    },
    measurements: {
      documentLength: ctx.documentLength + randomInRange(-30, 30),
      documentLineCount: ctx.documentLineCount + randomInRange(-2, 2),
      foundOffset: insertionOffset,
      compCharLen: ctx.compCharLen,
      numLines: ctx.numLines,
      timeToProduceMs: ctx.timeToProduceMs * (0.01 + Math.random() * 0.02),
      timeout: timeoutSec,
      insertionOffset,
      trackedOffset: insertionOffset,
      relativeLexEditDistance: stillHeuristic === 1 ? 0 : Math.random() * 0.3,
      charEditDistance: stillHeuristic === 1 ? 0 : randomInRange(1, 20),
      completionLexLength: randomInRange(5, 25),
      lexEditDistance: stillHeuristic === 1 ? 0 : randomInRange(0, 5),
      stillInCodeHeuristic: stillHeuristic,
      timeSinceIssuedMs: now - ctx.issuedTimestamp,
      timeSinceDisplayedMs: now - ctx.displayedTimestamp,
      current_time: currentTimeSeconds(state),
    },
  })
}

export function getStillInCodeTimeouts(): Array<number> {
  return STILL_IN_CODE_TIMEOUTS
}

// ============================================
// capturedAfterAccepted/Rejected (enhanced telemetry, iKey 3fdd7f28...)
// ============================================

export function buildCapturedAfterAcceptedEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  const now = Date.now()
  const insertionOffset = ctx.documentLength + randomInRange(-5, 5)

  return buildEnvelope(state, "copilot/ghostText.capturedAfterAccepted", {
    properties: {
      ...buildFullProperties(state, ctx),
      ...buildModelParams(ctx),
      choiceIndex: "0",
      clientCompletionId: ctx.clientCompletionId,
      compType: "full",
      reason: "speculative",
      gitRepoUrl: "",
      gitRepoHost: "",
      gitRepoOwner: "",
      gitRepoName: "",
      gitRepoPath: "/",
      hypotheticalPromptJson: "{}",
      hypotheticalPromptSuffixJson: "{}",
      capturedCodeJson: "{}",
      hypotheticalPromptJson_02: "{}",
    },
    measurements: {
      documentLength: ctx.documentLength + randomInRange(-20, 20),
      documentLineCount: ctx.documentLineCount + randomInRange(-2, 2),
      foundOffset: 0,
      compCharLen: ctx.compCharLen,
      numLines: ctx.numLines,
      timeToProduceMs: ctx.timeToProduceMs * (0.01 + Math.random() * 0.02),
      timeout: 30,
      insertionOffset,
      trackedOffset: insertionOffset,
      terminationOffsetInCapturedCode: 0,
      timeSinceIssuedMs: now - ctx.issuedTimestamp,
      timeSinceDisplayedMs: now - ctx.displayedTimestamp,
      current_time: currentTimeSeconds(state),
    },
    iKey: IKEY_API_TRACKING,
    envelopeName: ENHANCED_ENVELOPE_NAME,
  })
}

export function buildCapturedAfterRejectedEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  const now = Date.now()
  const insertionOffset = ctx.documentLength + randomInRange(-5, 5)

  return buildEnvelope(state, "copilot/ghostText.capturedAfterRejected", {
    properties: {
      ...buildFullProperties(state, ctx),
      ...buildModelParams(ctx),
      choiceIndex: "0",
      clientCompletionId: ctx.clientCompletionId,
      reason: "speculative",
      hypotheticalPromptJson: "{}",
      hypotheticalPromptSuffixJson: "{}",
      capturedCodeJson: "{}",
      hypotheticalPromptJson_02: "{}",
    },
    measurements: {
      documentLength: ctx.documentLength + randomInRange(-30, 30),
      documentLineCount: ctx.documentLineCount + randomInRange(-3, 3),
      foundOffset: 0,
      compCharLen: ctx.compCharLen,
      numLines: ctx.numLines,
      timeToProduceMs: ctx.timeToProduceMs * (0.2 + Math.random() * 0.3),
      timeout: 30,
      insertionOffset,
      trackedOffset: insertionOffset,
      terminationOffsetInCapturedCode: 0,
      timeSinceIssuedMs: now - ctx.issuedTimestamp,
      timeSinceDisplayedMs: now - ctx.displayedTimestamp,
      current_time: currentTimeSeconds(state),
    },
    iKey: IKEY_API_TRACKING,
    envelopeName: ENHANCED_ENVELOPE_NAME,
  })
}

// ============================================
// engine.prompt / engine.completion (enhanced telemetry)
// ============================================

export function buildEnginePromptEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  return buildEnvelope(state, "copilot/engine.prompt", {
    properties: {
      completionTextJson: '"[prompt content]"',
      choiceIndex: "0",
      headerRequestId: ctx.headerRequestId,
      ...buildCopilotMetadata(state),
      ...buildBaseSettingsProperties(state),
    },
    measurements: {
      timeSinceIssuedMs: Date.now() - ctx.issuedTimestamp,
      current_time: currentTimeSeconds(state),
    },
    iKey: IKEY_API_TRACKING,
    envelopeName: ENHANCED_ENVELOPE_NAME,
  })
}

export function buildEngineCompletionEnvelope(
  state: State,
  ctx: GhostTextContext,
): AppInsightsEnvelope {
  return buildEnvelope(state, "copilot/engine.completion", {
    properties: {
      completionTextJson: '"[completion content]"',
      choiceIndex: "0",
      headerRequestId: ctx.headerRequestId,
      ...buildCopilotMetadata(state),
      ...buildBaseSettingsProperties(state),
    },
    measurements: {
      timeSinceIssuedMs: Date.now() - ctx.issuedTimestamp,
      current_time: currentTimeSeconds(state),
    },
    iKey: IKEY_API_TRACKING,
    envelopeName: ENHANCED_ENVELOPE_NAME,
  })
}
