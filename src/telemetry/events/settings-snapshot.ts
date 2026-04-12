import type { State } from "~/lib/state"

import { STATIC_SETTINGS_SNAPSHOT } from "../constants"

/**
 * Build settings snapshot properties.
 * Uses static captured settings with dynamic overrides for session-specific values.
 */
export function buildSettingsSnapshotProperties(
  state: State,
): Record<string, string> {
  const snapshot: Record<string, string> = { ...STATIC_SETTINGS_SNAPSHOT }

  // Override dynamic fields
  if (state.telemetry) {
    snapshot["abexp.assignmentcontext"] = state.telemetry.experimentContext
  }

  if (state.sku) {
    snapshot["sku"] = state.sku
  }

  return snapshot
}
