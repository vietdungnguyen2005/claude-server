import type { TelemetryBatchQueue } from "./queue"

export interface TelemetryState {
  // Persistent identifiers (loaded from disk)
  sqmId: string // "{UUID}" format with braces
  devDeviceId: string // UUID format, no braces

  // VS Code metadata (fetched once at startup)
  vscodeCommitHash: string
  vscodeReleaseDate: string

  // Electron/Chromium versions (fetched from VS Code repo + CDN mapping)
  electronVersion: string
  chromiumVersion: string

  // Experiment extension versions (fetched from VS Marketplace API)
  experimentExtVersions: Record<string, string>

  // A/B experiment context
  experimentContext: string

  // 1DS ingestion key (resolved from local extension or fallback)
  oneDSIngestionKey: string

  // Batch queues (one per channel)
  channel1Queue: TelemetryBatchQueue // telemetry.individual
  channel2Queue: TelemetryBatchQueue // copilot-telemetry
  channel3Queue: TelemetryBatchQueue // 1DS OneCollector

  // Monotonic request counter for sequencing
  requestSequence: number

  // Server startup timestamp
  startedAt: number
}
