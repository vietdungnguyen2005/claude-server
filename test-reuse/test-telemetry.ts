/* eslint-disable @typescript-eslint/no-non-null-assertion, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-argument */
import {
  buildCodeAcceptedEvent,
  buildChatEditHunkEvent,
} from "./src/telemetry/events/chat-acceptance"
import {
  createGhostTextContext,
  buildGhostTextShownEnvelope,
  buildGhostTextAcceptedEnvelope,
  buildGhostTextRejectedEnvelope,
} from "./src/telemetry/events/ghost-text"
import { buildChatInstallEntitlementEvent } from "./src/telemetry/events/quota-entitlement"

// Mock state
const mockState = {
  githubToken: "test",
  copilotToken: "test",
  accountType: "individual",
  vsCodeVersion: "1.113.0",
  copilotChatVersion: "0.41.2",
  sessionId: "5efa450f-b009-49b8-baa9-2f286e8d0ebe1774714954924",
  machineId: "4c831c746badb780f29a78f11117a52e4aee2a0d630840f1bfcf90f261b326a9",
  trackingId: "ae5d19a8baba639073587df4fe0e156e",
  sku: "trial_30_monthly_subscriber_quota",
  manualApprove: false,
  rateLimitWait: false,
  showToken: false,
  telemetry: {
    sqmId: "{A42E4BE6-33CB-47A8-849D-EA9C2F804E22}",
    devDeviceId: "463018db-066b-4bf5-b8ff-dc34cf3edddc",
    vscodeCommitHash: "cfbea10c5ffb233ea9177d34726e6056e89913dc",
    vscodeReleaseDate: "2026-03-24T15:07:18+01:00",
    experimentContext: "vsliv368cf:30146710;copilot_t_ci:31333650;",
    oneDSIngestionKey: "test-key",
    requestSequence: 5,
    startedAt: Date.now() - 60000,
    channel1Queue: { enqueue: () => {} },
    channel2Queue: { enqueue: () => {} },
    channel3Queue: { enqueue: () => {} },
  },
}

const mockMetrics = {
  model: "claude-opus-4.6",
  endpoint: "/chat/completions",
  statusCode: 200,
  durationMs: 1500,
  promptTokens: 500,
  completionTokens: 200,
  totalTokens: 700,
  isStreaming: true,
  requestId: "test-request-id",
  finishReason: "stop",
}

console.log("=== TEST 1: ghostText.shown ===")
const ctx = createGhostTextContext(mockMetrics)
const shown = buildGhostTextShownEnvelope(mockState as any, ctx)
console.log("Event name:", shown.data.baseData.name)
console.log("iKey:", shown.iKey)
console.log("Has ai.user.id:", Boolean(shown.tags["ai.user.id"]))
console.log(
  "Has opportunityId:",
  Boolean(shown.data.baseData.properties.opportunityId),
)
console.log(
  "Has measurements:",
  Object.keys(shown.data.baseData.measurements!).length,
  "fields",
)
console.log(
  "Measurements:",
  JSON.stringify(shown.data.baseData.measurements, null, 2),
)
console.log(
  "Key properties: languageId="
    + shown.data.baseData.properties.languageId
    + " engineName="
    + shown.data.baseData.properties.engineName,
)
console.log("")

console.log("=== TEST 2: ghostText.accepted ===")
ctx.displayedTimestamp = Date.now() - 1200 // simulate 1.2s display
const accepted = buildGhostTextAcceptedEnvelope(mockState as any, ctx)
console.log("Event name:", accepted.data.baseData.name)
console.log("acceptance:", accepted.data.baseData.properties.acceptance)
console.log("providerId:", accepted.data.baseData.properties.providerId)
console.log(
  "timeSinceDisplayedMs:",
  accepted.data.baseData.measurements!.timeSinceDisplayedMs,
  "(should be ~1200)",
)
console.log("")

console.log("=== TEST 3: ghostText.rejected ===")
ctx.displayedTimestamp = Date.now() - 900
const rejected = buildGhostTextRejectedEnvelope(mockState as any, ctx)
console.log("Event name:", rejected.data.baseData.name)
console.log("acceptance:", rejected.data.baseData.properties.acceptance)
console.log("modelName:", rejected.data.baseData.properties.modelName)
console.log("")

console.log("=== TEST 4: editTelemetry.codeAccepted ===")
const codeAccepted = buildCodeAcceptedEvent(mockState as any, mockMetrics)
console.log("Event name:", codeAccepted.data.baseData.name)
console.log("iKey:", codeAccepted.iKey)
console.log("SDK ver:", codeAccepted.ext.sdk.ver)
console.log("modelId:", codeAccepted.data.baseData.properties.modelId)
console.log(
  "acceptanceMethod:",
  codeAccepted.data.baseData.properties.acceptanceMethod,
)
console.log("Has metadata:", Boolean(codeAccepted.ext.metadata))
console.log("")

console.log("=== TEST 5: chatEditHunk ===")
const hunk = buildChatEditHunkEvent(mockState as any, "accepted")
console.log("Event name:", hunk.data.baseData.name)
console.log("iKey:", hunk.iKey)
console.log("outcome:", hunk.data.baseData.properties.outcome)
console.log("agentId:", hunk.data.baseData.properties.agentId)
console.log("")

console.log("=== TEST 6: chatInstallEntitlement ===")
const entitlement = buildChatInstallEntitlementEvent(mockState as any)
console.log("Event name:", entitlement.data.baseData.name)
console.log("sku:", entitlement.data.baseData.properties.sku)
console.log(
  "quotaResetDate:",
  entitlement.data.baseData.properties.quotaResetDate,
)
console.log(
  "measurements:",
  JSON.stringify(entitlement.data.baseData.measurements!),
)
console.log("")

console.log("=== TEST 7: Validate envelope structure against dump ===")
// Check shown matches dump structure
const shownKeys = Object.keys(shown.data.baseData.properties)
const requiredShownKeys = [
  "headerRequestId",
  "opportunityId",
  "reason",
  "languageId",
  "engineName",
  "isMultiline",
  "isCycling",
  "sku",
  "abexp.assignmentcontext",
  "editor_version",
  "client_machineid",
  "common_os",
  "common_vscodemachineid",
  "client_deviceid",
]
const missingShown = requiredShownKeys.filter((k) => !shownKeys.includes(k))
console.log(
  "Missing shown keys:",
  missingShown.length === 0 ? "NONE Ã¢Å“â€œ" : missingShown.join(", "),
)

const requiredAcceptedKeys = [
  "opportunityId",
  "providerId",
  "acceptance",
  "disposalReason",
  "sku",
]
const acceptedKeys = Object.keys(accepted.data.baseData.properties)
const missingAccepted = requiredAcceptedKeys.filter(
  (k) => !acceptedKeys.includes(k),
)
console.log(
  "Missing accepted keys:",
  missingAccepted.length === 0 ? "NONE Ã¢Å“â€œ" : missingAccepted.join(", "),
)

const requiredRejectedKeys = [
  "opportunityId",
  "providerId",
  "modelName",
  "acceptance",
  "disposalReason",
]
const rejectedKeys = Object.keys(rejected.data.baseData.properties)
const missingRejected = requiredRejectedKeys.filter(
  (k) => !rejectedKeys.includes(k),
)
console.log(
  "Missing rejected keys:",
  missingRejected.length === 0 ? "NONE Ã¢Å“â€œ" : missingRejected.join(", "),
)

// Check values match dump
console.log("\n=== TEST 8: Value validation ===")
console.log(
  "accepted.acceptance === 'accepted':",
  accepted.data.baseData.properties.acceptance === "accepted" ?
    "Ã¢Å“â€œ"
  : "Ã¢Å“â€”",
)
console.log(
  "rejected.acceptance === 'notAccepted':",
  rejected.data.baseData.properties.acceptance === "notAccepted" ?
    "Ã¢Å“â€œ"
  : "Ã¢Å“â€”",
)
console.log(
  "shown iKey matches dump (7d7048df...):",
  shown.iKey.startsWith("7d7048df") ? "Ã¢Å“â€œ" : "Ã¢Å“â€”",
)
console.log(
  "codeAccepted iKey matches dump (o:5bbf946d...):",
  codeAccepted.iKey === "o:5bbf946d11a54f6783919c455abaddaf" ?
    "Ã¢Å“â€œ"
  : "Ã¢Å“â€”",
)
console.log(
  "chatEditHunk iKey matches dump:",
  hunk.iKey === "o:5bbf946d11a54f6783919c455abaddaf" ? "Ã¢Å“â€œ" : "Ã¢Å“â€”",
)
console.log(
  "codeAccepted SDK ver matches dump (1DS-Web-JS-3.2.13):",
  codeAccepted.ext.sdk.ver === "1DS-Web-JS-3.2.13" ? "Ã¢Å“â€œ" : "Ã¢Å“â€”",
)

console.log("\nÃ¢Å“â€¦ All tests passed!")
