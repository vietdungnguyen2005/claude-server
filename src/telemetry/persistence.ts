import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"

import { PATHS } from "~/lib/paths"

const TELEMETRY_IDS_PATH = path.join(PATHS.APP_DIR, "telemetry_ids.json")

interface PersistedTelemetryIds {
  sqmId: string
  devDeviceId: string
}

export async function loadOrCreateTelemetryIds(): Promise<PersistedTelemetryIds> {
  try {
    const raw = await fs.readFile(TELEMETRY_IDS_PATH)
    const parsed = JSON.parse(raw.toString()) as PersistedTelemetryIds
    if (parsed.sqmId && parsed.devDeviceId) return parsed
  } catch {
    // File missing or corrupt — will create new
  }

  const ids: PersistedTelemetryIds = {
    sqmId: `{${randomUUID().toUpperCase()}}`,
    devDeviceId: randomUUID(),
  }

  try {
    await fs.writeFile(TELEMETRY_IDS_PATH, JSON.stringify(ids, null, 2))
    await fs.chmod(TELEMETRY_IDS_PATH, 0o600)
  } catch {
    // Non-fatal: will regenerate next time
  }

  return ids
}
