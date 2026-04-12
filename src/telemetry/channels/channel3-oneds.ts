import consola from "consola"

import type { State } from "~/lib/state"

import type { OneDSEvent } from "../types"

import { buildCommonProperties } from "../common-properties"
import { CHANNEL3_ENDPOINT, IKEY_ONEDS, ONEDS_SDK_VERSION } from "../constants"

// Bug R5.3: Track time-delta from 1DS collector responses for subsequent requests
let cachedTimeDelta: string = "use-collector-delta"

interface BuildOneDSEventOptions {
  eventName: string
  properties: Record<string, string | boolean | number>
  measurements?: Record<string, number>
  metadataMeasurements?: Record<string, { t: 6 }>
}

/**
 * Build a 1DS event (for mobile.events.data.microsoft.com)
 */
export function buildOneDSEvent(
  state: State,
  options: BuildOneDSEventOptions,
): OneDSEvent {
  const common = buildCommonProperties(state)

  const event: OneDSEvent = {
    name: options.eventName,
    time: new Date().toISOString(),
    ver: "4.0",
    iKey: IKEY_ONEDS,
    ext: {
      sdk: { ver: ONEDS_SDK_VERSION },
      web: { consentDetails: '{"GPC_DataSharingOptIn":false}' },
    },
    data: {
      baseData: {
        name: options.eventName,
        properties: { ...common, ...options.properties },
        measurements: options.measurements,
      },
    },
  }

  // Add metadata for measurements type hints if present
  if (
    options.metadataMeasurements
    && Object.keys(options.metadataMeasurements).length > 0
  ) {
    event.ext.metadata = {
      f: {
        baseData: {
          f: {
            measurements: {
              f: options.metadataMeasurements,
            },
          },
        },
      },
    }
  }

  return event
}

/**
 * Send a batch of 1DS events as NDJSON
 * Includes required OneCollector headers: apikey, client-id, client-version, upload-time
 */
export async function sendOneDSBatch(
  events: Array<unknown>,
  ingestionKey: string,
  userAgent?: string,
): Promise<void> {
  if (events.length === 0) return
  try {
    const body = events.map((e) => JSON.stringify(e)).join("\n")
    const response = await fetch(
      `${CHANNEL3_ENDPOINT}?cors=true&content-type=application/x-json-stream`,
      {
        method: "POST",
        headers: {
          "content-type": "application/x-json-stream",
          apikey: ingestionKey,
          "client-id": "NO_AUTH",
          "client-version": ONEDS_SDK_VERSION,
          "upload-time": String(Date.now()),
          "time-delta-to-apply-millis": cachedTimeDelta,
          "cache-control": "no-cache, no-store",
          ...(userAgent && {
            "user-agent": userAgent,
            "x-vscode-user-agent-library-version": "electron-fetch",
          }),
        },
        body,
      },
    )
    if (response.ok) {
      // Bug R5.3: Parse time-delta from collector response for subsequent requests
      const timeDelta = response.headers.get("time-delta-millis")
      if (timeDelta) {
        // eslint-disable-next-line require-atomic-updates -- intentional: latest server delta always wins
        cachedTimeDelta = timeDelta
      }
      consola.debug(`1DS telemetry sent: ${events.length} events`)
    } else {
      consola.debug(`1DS telemetry send failed: ${response.status}`)
    }
  } catch (error) {
    consola.debug("1DS telemetry send error:", error)
  }
}
