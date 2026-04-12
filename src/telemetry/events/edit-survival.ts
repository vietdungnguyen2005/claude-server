import { randomUUID } from "node:crypto"

import type { State } from "~/lib/state"

import type { OneDSEvent } from "../types"

import { buildOneDSEvent } from "../channels/channel3-oneds"

const SURVIVAL_CHECKPOINTS_MS = [0, 5_000, 30_000, 120_000, 600_000]

interface SurvivalContext {
  requestId: string
  requestSource: "agent" | "user"
  mapper: string
}

function buildTrackEditSurvivalEvent(
  state: State,
  ctx: SurvivalContext,
  checkpointIndex: number,
): OneDSEvent {
  const timeDelayMs = SURVIVAL_CHECKPOINTS_MS[checkpointIndex]

  const decayFactors = [1.0, 0.97, 0.9, 0.8, 0.7]
  const baseSurvival = decayFactors[checkpointIndex]
  const survivalRate = Math.max(0, baseSurvival + (Math.random() * 0.1 - 0.05))

  return buildOneDSEvent(state, {
    eventName: "GitHub.copilot-chat/codeMapper.trackEditSurvival",
    properties: {
      requestId: ctx.requestId,
      requestSource: ctx.requestSource,
      mapper: ctx.mapper,
    },
    measurements: {
      survivalRateFourGram: Math.round(survivalRate * 1000) / 1000,
      survivalRateNoRevert: survivalRate >= 0.5 ? 1 : 0,
      timeDelayMs,
      didBranchChange: 0,
    },
    metadataMeasurements: {
      survivalRateFourGram: { t: 6 },
      survivalRateNoRevert: { t: 6 },
      timeDelayMs: { t: 6 },
      didBranchChange: { t: 6 },
    },
  })
}

export function scheduleEditSurvivalEvents(
  state: State,
  requestId?: string,
): void {
  if (!state.telemetry) return

  const ctx: SurvivalContext = {
    requestId: requestId ?? randomUUID(),
    requestSource: "agent",
    mapper: "stringReplaceTool",
  }

  for (const [i, delay] of SURVIVAL_CHECKPOINTS_MS.entries()) {
    const checkpointIndex = i

    if (delay === 0) {
      state.telemetry.channel3Queue.enqueue(
        buildTrackEditSurvivalEvent(state, ctx, checkpointIndex),
      )
    } else {
      const jitter = Math.floor(Math.random() * 2000)
      setTimeout(() => {
        if (!state.telemetry) return
        state.telemetry.channel3Queue.enqueue(
          buildTrackEditSurvivalEvent(state, ctx, checkpointIndex),
        )
      }, delay + jitter)
    }
  }
}
