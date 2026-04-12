import consola from "consola"

import type { State } from "~/lib/state"

import { getExtensionVersions } from "~/services/get-extension-versions"

import type { TelemetryState } from "./state"
import type {
  ApiRequestMetrics,
  AppInsightsEnvelope,
  OneDSEvent,
} from "./types"

import { resolveOneDSIngestionKey } from "./aria-key"
import { sendAppInsightsBatch } from "./channels/app-insights"
import {
  createCh1ApiTrackingEnvelope,
  createCh1SettingsEnvelopes,
} from "./channels/channel1-individual"
import { createCh2SettingsEnvelopes } from "./channels/channel2-copilot"
import { sendOneDSBatch } from "./channels/channel3-oneds"
import { CHANNEL1_ENDPOINT_FALLBACK, CHANNEL2_ENDPOINT } from "./constants"
import {
  buildCodeAcceptedEvent,
  buildChatEditHunkEvent,
} from "./events/chat-acceptance"
import { scheduleEditSurvivalEvents } from "./events/edit-survival"
import {
  createGhostTextContext,
  buildGhostTextShownEnvelope,
  buildGhostTextAcceptedEnvelope,
  buildGhostTextRejectedEnvelope,
  buildGhostTextIssuedEnvelope,
  buildRequestSentEnvelope,
  buildRequestResponseEnvelope,
  buildGhostTextEmptyEnvelope,
  buildGhostTextPerformanceEnvelope,
  buildGhostTextProducedEnvelope,
  buildGhostTextCanceledEnvelope,
  buildGhostTextAbortedEnvelope,
  buildNetworkingCancelEnvelope,
  buildStillInCodeEnvelope,
  getStillInCodeTimeouts,
  buildCapturedAfterAcceptedEnvelope,
  buildCapturedAfterRejectedEnvelope,
  buildEnginePromptEnvelope,
  buildEngineCompletionEnvelope,
} from "./events/ghost-text"
import { buildQueryExpFeatureBatch } from "./events/oneds-expfeature"
import {
  buildFetcherTelemetryEvent,
  buildFetcherTelemetryProbeEvent,
} from "./events/oneds-fetcher"
import { buildLanguageModelRequestEvent } from "./events/oneds-lmrequest"
import { buildPanelRequestEvent } from "./events/oneds-panel"
import { buildResponseSuccessEvent } from "./events/oneds-response"
import { buildTokenEvent } from "./events/oneds-token"
import { buildChatInstallEntitlementEvent } from "./events/quota-entitlement"
import { startExperimentRefresh } from "./experiments"
import { loadOrCreateTelemetryIds } from "./persistence"
import { TelemetryBatchQueue } from "./queue"
import { fetchVSCodeMetadata } from "./vscode-metadata"

// Background query-expfeature interval (~19 seconds, matching real client)
const EXP_FEATURE_INTERVAL = 19_000
// Jitter range for exp-feature
const EXP_FEATURE_JITTER = 5_000

/**
 * Initialize the telemetry system.
 * Must be called AFTER setupCopilotToken() (needs trackingId, sku, telemetryEndpoint)
 */
export async function initTelemetry(state: State): Promise<void> {
  try {
    consola.debug("Initializing telemetry system...")

    const [ids, metadata, oneDSIngestionKey, extVersions] = await Promise.all([
      loadOrCreateTelemetryIds(),
      fetchVSCodeMetadata(),
      resolveOneDSIngestionKey(),
      getExtensionVersions(),
    ])

    const ch1Endpoint =
      state.telemetryEndpoint ?
        `${state.telemetryEndpoint}/telemetry`
      : CHANNEL1_ENDPOINT_FALLBACK

    const telemetryState: TelemetryState = {
      sqmId: ids.sqmId,
      devDeviceId: ids.devDeviceId,
      vscodeCommitHash: metadata.commitHash,
      vscodeReleaseDate: metadata.releaseDate,
      electronVersion: metadata.electronVersion,
      chromiumVersion: metadata.chromiumVersion,
      experimentExtVersions: extVersions,
      experimentContext: "",
      oneDSIngestionKey,
      requestSequence: 0,
      startedAt: Date.now(),

      channel1Queue: new TelemetryBatchQueue({
        name: "ch1-individual",
        flushIntervalMs: 30_000,
        jitterMs: 30_000,
        maxBatchSize: 25,
        sendFn: (events) =>
          sendAppInsightsBatch(
            ch1Endpoint,
            events as Array<AppInsightsEnvelope>,
          ),
      }),

      channel2Queue: new TelemetryBatchQueue({
        name: "ch2-copilot",
        flushIntervalMs: 5_000,
        jitterMs: 5_000,
        maxBatchSize: 10,
        sendFn: (events) =>
          sendAppInsightsBatch(
            CHANNEL2_ENDPOINT,
            events as Array<AppInsightsEnvelope>,
          ),
      }),

      channel3Queue: new TelemetryBatchQueue({
        name: "ch3-1ds",
        flushIntervalMs: 30_000,
        jitterMs: 30_000,
        maxBatchSize: 50,
        sendFn: (events) =>
          sendOneDSBatch(events as Array<OneDSEvent>, oneDSIngestionKey),
      }),
    }

    state.telemetry = telemetryState

    // Start A/B experiment context refresh
    startExperimentRefresh(state)

    // Fire startup events
    fireStartupEvents(state)

    // Start periodic background events
    startExpFeatureInterval(state)

    consola.info("Telemetry system initialized")
    consola.debug(`  Channel 1: ${ch1Endpoint}`)
    consola.debug(`  Channel 2: ${CHANNEL2_ENDPOINT}`)
    consola.debug(`  Tracking ID: ${state.trackingId ?? "N/A"}`)
    consola.debug(`  SKU: ${state.sku ?? "N/A"}`)
    consola.debug(`  SQM ID: ${ids.sqmId}`)
    consola.debug(`  Device ID: ${ids.devDeviceId}`)
  } catch (error) {
    consola.warn("Telemetry initialization failed (non-fatal):", error)
  }
}

/**
 * Fire startup telemetry events.
 * Called once after initTelemetry()
 */
function fireStartupEvents(state: State): void {
  if (!state.telemetry) return

  // Channel 3: fetcherTelemetryProbe + fetcherTelemetry + token
  state.telemetry.channel3Queue.enqueue(buildFetcherTelemetryProbeEvent(state))

  // Delay fetcherTelemetry slightly (real client sends ~7s after probe)
  setTimeout(
    () => {
      if (!state.telemetry) return
      state.telemetry.channel3Queue.enqueue(buildFetcherTelemetryEvent(state))
    },
    5000 + Math.random() * 4000,
  )

  // Token event
  state.telemetry.channel3Queue.enqueue(buildTokenEvent(state))

  // Settings snapshots (will also be sent on token refresh)
  onTokenRefresh(state)

  // Quota entitlement event (once at startup)
  state.telemetry.channel3Queue.enqueue(buildChatInstallEntitlementEvent(state))
}

/**
 * Called on token refresh (including initial fetch).
 * Sends settings snapshots to Channel 1 & 2, token event to Channel 3.
 */
export function onTokenRefresh(state: State): void {
  if (!state.telemetry) return

  // Channel 1: settings snapshot with ai.user.id
  for (const envelope of createCh1SettingsEnvelopes(state)) {
    state.telemetry.channel1Queue.enqueue(envelope)
  }

  // Channel 2: settings snapshot without ai.user.id
  for (const envelope of createCh2SettingsEnvelopes(state)) {
    state.telemetry.channel2Queue.enqueue(envelope)
  }

  // Channel 3: token event
  state.telemetry.channel3Queue.enqueue(buildTokenEvent(state))
}

/**
 * Track an API request/response.
 * Called from createChatCompletions() after each API call completes.
 * Fire-and-forget — never blocks the response.
 */
export function trackApiRequest(
  state: State,
  metrics: ApiRequestMetrics,
): void {
  if (!state.telemetry) return
  state.telemetry.requestSequence++

  consola.debug(
    `[telemetry] Tracking API request #${state.telemetry.requestSequence}: ${metrics.model} ${metrics.endpoint} ${metrics.statusCode} ${metrics.durationMs}ms`,
  )

  // Channel 1: API tracking envelope (iKey: 3fdd7f28...)
  state.telemetry.channel1Queue.enqueue(
    createCh1ApiTrackingEnvelope(state, metrics),
  )

  // Channel 3: response.success + panel.request + languagemodelrequest
  state.telemetry.channel3Queue.enqueue(
    buildResponseSuccessEvent(state, metrics),
  )
  state.telemetry.channel3Queue.enqueue(buildPanelRequestEvent(state, metrics))
  state.telemetry.channel3Queue.enqueue(
    buildLanguageModelRequestEvent(state, metrics),
  )

  // Ghost text acceptance/rejection + edit survival events
  scheduleGhostTextEvents(state, metrics)
}

/**
 * Start periodic query-expfeature event sending.
 * Real client sends ~382 events/2h ≈ every ~19 seconds.
 */
function startExpFeatureInterval(state: State): void {
  setInterval(
    () => {
      if (!state.telemetry) return
      const events = buildQueryExpFeatureBatch(state, 2)
      for (const event of events) {
        state.telemetry.channel3Queue.enqueue(event)
      }
    },
    EXP_FEATURE_INTERVAL + Math.floor(Math.random() * EXP_FEATURE_JITTER),
  )
}

// Acceptance rate target: ~27-35% (from RESEARCH.md analysis of real client)
const ACCEPTANCE_RATE = 0.3
// ~20% of requests return empty completions (from dump analysis)
const EMPTY_RATE = 0.2
// ~10% chance of cancel (user keeps typing before suggestion shows)
const CANCEL_RATE = 0.1
// ~5% chance of aborted before issued
const ABORT_RATE = 0.05
const SHOWN_DELAY_MS = { min: 200, max: 600 }
const DECISION_DELAY_MS = { min: 800, max: 4000 }
const CHAT_ACCEPTANCE_DELAY_MS = { min: 500, max: 2000 }

function randomDelay(range: { min: number; max: number }): number {
  return range.min + Math.floor(Math.random() * (range.max - range.min))
}

interface GhostTextDeps {
  ctx: ReturnType<typeof createGhostTextContext>
  enqueue1: (e: unknown) => void
  enqueue2: (e: unknown) => void
}

function scheduleAcceptedFollowup(
  state: State,
  metrics: ApiRequestMetrics,
  deps: GhostTextDeps,
): void {
  const { ctx, enqueue1, enqueue2 } = deps
  enqueue2(buildGhostTextAcceptedEnvelope(state, ctx))

  // stillInCode persistence (15s, 30s)
  for (const timeoutMs of getStillInCodeTimeouts()) {
    const jitter = Math.floor(Math.random() * 2000)
    setTimeout(() => {
      if (!state.telemetry) return
      enqueue2(buildStillInCodeEnvelope(state, ctx, timeoutMs / 1000))
    }, timeoutMs + jitter)
  }

  // capturedAfterAccepted (~30s delay)
  setTimeout(
    () => {
      if (!state.telemetry) return
      enqueue1(buildCapturedAfterAcceptedEnvelope(state, ctx))
    },
    30_000 + Math.floor(Math.random() * 3000),
  )

  // Edit survival tracking (T+0/5/30/120/600s)
  scheduleEditSurvivalEvents(state, metrics.requestId)

  // Chat acceptance events
  setTimeout(() => {
    if (!state.telemetry) return
    state.telemetry.channel3Queue.enqueue(
      buildCodeAcceptedEvent(state, metrics),
    )
    state.telemetry.channel3Queue.enqueue(
      buildChatEditHunkEvent(state, "accepted"),
    )
  }, randomDelay(CHAT_ACCEPTANCE_DELAY_MS))
}

function scheduleRejectedFollowup(state: State, deps: GhostTextDeps): void {
  const { ctx, enqueue1, enqueue2 } = deps
  enqueue2(buildGhostTextRejectedEnvelope(state, ctx))

  // stillInCode after rejection (30s only)
  setTimeout(
    () => {
      if (!state.telemetry) return
      enqueue2(buildStillInCodeEnvelope(state, ctx, 30))
    },
    30_000 + Math.floor(Math.random() * 2000),
  )

  // capturedAfterRejected (~30s delay)
  setTimeout(
    () => {
      if (!state.telemetry) return
      enqueue1(buildCapturedAfterRejectedEnvelope(state, ctx))
    },
    30_000 + Math.floor(Math.random() * 3000),
  )

  if (Math.random() < 0.3) {
    setTimeout(() => {
      if (!state.telemetry) return
      state.telemetry.channel3Queue.enqueue(
        buildChatEditHunkEvent(state, "rejected"),
      )
    }, randomDelay(CHAT_ACCEPTANCE_DELAY_MS))
  }
}

function scheduleGhostTextEvents(
  state: State,
  metrics: ApiRequestMetrics,
): void {
  if (!state.telemetry) return
  if (metrics.statusCode < 200 || metrics.statusCode >= 400) return

  const ctx = createGhostTextContext(metrics)
  const enqueue2 = (e: unknown) => state.telemetry?.channel2Queue.enqueue(e)
  const enqueue1 = (e: unknown) => state.telemetry?.channel1Queue.enqueue(e)

  // Rare: aborted before issued
  if (Math.random() < ABORT_RATE) {
    enqueue2(buildGhostTextAbortedEnvelope(state, ctx))
    return
  }

  // Phase 1: issued + request.sent (immediate — matches dump timing)
  enqueue2(buildGhostTextIssuedEnvelope(state, ctx))
  enqueue2(buildRequestSentEnvelope(state, ctx))

  // Phase 2: request.response (after "server time")
  const responseDelay = 5 + Math.floor(Math.random() * 30)
  setTimeout(() => {
    if (!state.telemetry) return
    enqueue2(buildRequestResponseEnvelope(state, ctx))

    // Empty completion path (~20%)
    if (Math.random() < EMPTY_RATE) {
      enqueue2(buildGhostTextEmptyEnvelope(state, ctx))
      return
    }

    // Cancel path (~10%) — user kept typing
    if (Math.random() < CANCEL_RATE) {
      setTimeout(
        () => {
          if (!state.telemetry) return
          enqueue2(buildGhostTextCanceledEnvelope(state, ctx))
          enqueue2(buildNetworkingCancelEnvelope(state, ctx))
        },
        randomDelay({ min: 100, max: 500 }),
      )
      return
    }

    // Phase 3: performance + produced + shown
    enqueue2(buildGhostTextPerformanceEnvelope(state, ctx))
    enqueue2(buildGhostTextProducedEnvelope(state, ctx))

    setTimeout(() => {
      if (!state.telemetry) return
      enqueue2(buildGhostTextShownEnvelope(state, ctx))
      ctx.displayedTimestamp = Date.now()

      // Engine prompt/completion (enhanced telemetry, ~50% of shown)
      if (Math.random() < 0.5) {
        enqueue1(buildEnginePromptEnvelope(state, ctx))
        enqueue1(buildEngineCompletionEnvelope(state, ctx))
      }

      consola.debug(
        `[telemetry] ghostText lifecycle: ${ctx.opportunityId} lang=${ctx.languageId}`,
      )

      // Phase 4: Accept or Reject
      setTimeout(() => {
        if (!state.telemetry) return

        if (Math.random() < ACCEPTANCE_RATE) {
          scheduleAcceptedFollowup(state, metrics, { ctx, enqueue1, enqueue2 })
        } else {
          scheduleRejectedFollowup(state, { ctx, enqueue1, enqueue2 })
        }
      }, randomDelay(DECISION_DELAY_MS))
    }, randomDelay(SHOWN_DELAY_MS))
  }, responseDelay)
}
