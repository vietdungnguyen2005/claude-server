import consola from "consola"
import { hostname } from "node:os"
import os from "node:os"
import { gzipSync } from "node:zlib"

import type { State } from "~/lib/state"

import type { AppInsightsEnvelope } from "../types"

import { AI_SDK_VERSION } from "../constants"

function getOsName(): string {
  if (process.platform === "win32") return "Windows_NT"
  if (process.platform === "darwin") return "Darwin"
  return "Linux"
}

/**
 * Build an Application Insights envelope (used by Channels 1 & 2)
 */
export function buildEnvelope(
  state: State,
  options: {
    iKey: string
    eventName?: string
    properties: Record<string, string>
    measurements?: Record<string, number>
    includeUserId: boolean
  },
): AppInsightsEnvelope {
  const osName = getOsName()

  const iKeyClean = options.iKey.replaceAll("-", "")
  const envelopeName = `Microsoft.ApplicationInsights.${iKeyClean}.Event`

  const tags: Record<string, string> = {
    "ai.device.id": "",
    "ai.cloud.roleInstance": hostname(),
    "ai.device.osVersion": `${osName} ${os.release()}`,
    "ai.cloud.role": "Web",
    "ai.device.osArchitecture": process.arch,
    "ai.device.osPlatform": process.platform,
    "ai.internal.sdkVersion": AI_SDK_VERSION,
    "ai.session.id": state.sessionId ?? "",
  }

  // Bug 2.12: Only include ai.application.ver for Channel 1 (includeUserId=true)
  // Channel 2 in the dump does NOT have this tag
  if (options.includeUserId) {
    tags["ai.application.ver"] = "unknown"
  }

  if (options.includeUserId && state.trackingId) {
    tags["ai.user.id"] = state.trackingId
  }

  // Bug 2.9: baseData.name should be the event name, not the envelope name
  const baseDataName = options.eventName ?? envelopeName

  // Bug 2.10: Only include measurements if non-empty
  const baseData: AppInsightsEnvelope["data"]["baseData"] = {
    ver: 2,
    name: baseDataName,
    properties: options.properties,
    measurements: {} as Record<string, number>,
  }

  if (options.measurements && Object.keys(options.measurements).length > 0) {
    baseData.measurements = options.measurements
  } else {
    // Bug 2.10: Omit empty measurements entirely
    delete (baseData as Record<string, unknown>).measurements
  }

  return {
    ver: 1,
    name: envelopeName,
    time: new Date().toISOString(),
    sampleRate: 100,
    iKey: options.iKey,
    tags,
    data: {
      baseType: "EventData",
      baseData: baseData,
    },
  }
}

/**
 * Send a batch of Application Insights envelopes
 */
export async function sendAppInsightsBatch(
  endpoint: string,
  envelopes: Array<unknown>,
): Promise<void> {
  try {
    const ndjsonBody = envelopes.map((e) => JSON.stringify(e)).join("\n")
    const compressed = gzipSync(ndjsonBody)

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/x-json-stream",
        "content-encoding": "gzip",
      },
      body: compressed,
    })
    if (response.ok) {
      const result = (await response.json()) as {
        itemsReceived?: number
        itemsAccepted?: number
      }
      consola.debug(
        `AI telemetry sent: ${envelopes.length} envelopes, accepted: ${result.itemsAccepted ?? 0}/${result.itemsReceived ?? 0}`,
      )
    } else {
      consola.debug(`AI telemetry send failed: ${response.status}`)
    }
  } catch (error) {
    consola.debug("AI telemetry send error:", error)
  }
}
