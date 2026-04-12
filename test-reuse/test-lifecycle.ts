/* eslint-disable max-params, @typescript-eslint/no-non-null-assertion, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call */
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
} from "./src/telemetry/events/ghost-text"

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
} as any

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

let passed = 0
let failed = 0

function assert(name: string, condition: boolean, detail?: string) {
  if (condition) {
    passed++
    console.log(`  OK: ${name}`)
  } else {
    failed++
    console.log(`  FAIL: ${name}${detail ? ` (${detail})` : ""}`)
  }
}

function testEnvelopeStructure(
  name: string,
  envelope: any,
  expectedEventName: string,
  expectedIKey?: string,
) {
  console.log(`\n--- ${name} ---`)
  assert("has ver=1", envelope.ver === 1)
  assert(
    "has time ISO string",
    typeof envelope.time === "string" && envelope.time.includes("T"),
  )
  assert("has sampleRate=100", envelope.sampleRate === 100)
  assert(
    "has iKey",
    typeof envelope.iKey === "string" && envelope.iKey.length > 10,
  )
  if (expectedIKey) {
    assert(
      `iKey matches ${expectedIKey.slice(0, 8)}...`,
      envelope.iKey === expectedIKey,
    )
  }
  assert("has tags object", typeof envelope.tags === "object")
  assert(
    "has ai.session.id",
    typeof envelope.tags["ai.session.id"] === "string",
  )
  assert("has ai.user.id", typeof envelope.tags["ai.user.id"] === "string")
  assert("data.baseType=EventData", envelope.data.baseType === "EventData")
  assert("data.baseData.ver=2", envelope.data.baseData.ver === 2)
  assert(
    `event name = ${expectedEventName}`,
    envelope.data.baseData.name === expectedEventName,
    `got: ${envelope.data.baseData.name}`,
  )
  assert(
    "has properties object",
    typeof envelope.data.baseData.properties === "object",
  )
  assert(
    "has measurements object",
    typeof envelope.data.baseData.measurements === "object",
  )
}

// Create context
const ctx = createGhostTextContext(mockMetrics)

// TEST: ghostText.issued
testEnvelopeStructure(
  "ghostText.issued",
  buildGhostTextIssuedEnvelope(mockState, ctx),
  "copilot/ghostText.issued",
  "7d7048df-6dd0-4048-bb23-b716c1461f8f",
)
const issued = buildGhostTextIssuedEnvelope(mockState, ctx)
assert(
  "has promptCharLen measurement",
  typeof issued.data.baseData.measurements!.promptCharLen === "number",
)
assert(
  "has promptComputeTimeMs",
  typeof issued.data.baseData.measurements!.promptComputeTimeMs === "number",
)
assert(
  "has headerRequestId prop",
  typeof issued.data.baseData.properties.headerRequestId === "string",
)
assert(
  "has opportunityId prop",
  typeof issued.data.baseData.properties.opportunityId === "string",
)

// TEST: request.sent
testEnvelopeStructure(
  "request.sent",
  buildRequestSentEnvelope(mockState, ctx),
  "copilot/request.sent",
)
const sent = buildRequestSentEnvelope(mockState, ctx)
assert(
  "has promptCharLen",
  typeof sent.data.baseData.measurements!.promptCharLen === "number",
)
assert(
  "has documentLength",
  typeof sent.data.baseData.measurements!.documentLength === "number",
)

// TEST: request.response
testEnvelopeStructure(
  "request.response",
  buildRequestResponseEnvelope(mockState, ctx),
  "copilot/request.response",
)
const resp = buildRequestResponseEnvelope(mockState, ctx)
assert(
  "has totalTimeMs",
  typeof resp.data.baseData.measurements!.totalTimeMs === "number",
)

// TEST: ghostText.empty
testEnvelopeStructure(
  "ghostText.empty",
  buildGhostTextEmptyEnvelope(mockState, ctx),
  "copilot/ghostText.empty",
)
const empty = buildGhostTextEmptyEnvelope(mockState, ctx)
assert(
  "has headerRequestId",
  typeof empty.data.baseData.properties.headerRequestId === "string",
)
assert(
  "has opportunityId",
  typeof empty.data.baseData.properties.opportunityId === "string",
)

// TEST: ghostText.performance
testEnvelopeStructure(
  "ghostText.performance",
  buildGhostTextPerformanceEnvelope(mockState, ctx),
  "copilot/ghostText.performance",
)
const perf = buildGhostTextPerformanceEnvelope(mockState, ctx)
assert(
  "has requestTimeMs",
  typeof perf.data.baseData.measurements!.requestTimeMs === "number",
)
assert(
  "has deltaMs",
  typeof perf.data.baseData.measurements!.deltaMs === "number",
)
assert(
  "has completionCharLen",
  typeof perf.data.baseData.measurements!.completionCharLen === "number",
)

// TEST: ghostText.produced
testEnvelopeStructure(
  "ghostText.produced",
  buildGhostTextProducedEnvelope(mockState, ctx),
  "copilot/ghostText.produced",
)
const produced = buildGhostTextProducedEnvelope(mockState, ctx)
assert(
  "has presentation=ghostText",
  produced.data.baseData.properties.presentation === "ghostText",
)
assert(
  "has feature=inlineCompletion",
  produced.data.baseData.properties.feature === "inlineCompletion",
)
assert(
  "has modelId",
  typeof produced.data.baseData.properties.modelId === "string",
)

// TEST: ghostText.shown (already tested, quick check)
testEnvelopeStructure(
  "ghostText.shown",
  buildGhostTextShownEnvelope(mockState, ctx),
  "copilot/ghostText.shown",
)

// TEST: ghostText.canceled
testEnvelopeStructure(
  "ghostText.canceled",
  buildGhostTextCanceledEnvelope(mockState, ctx),
  "copilot/ghostText.canceled",
)
const canceled = buildGhostTextCanceledEnvelope(mockState, ctx)
assert(
  "disposalReason=TokenCancellation",
  canceled.data.baseData.properties.disposalReason === "TokenCancellation",
)
assert(
  "acceptance=notAccepted",
  canceled.data.baseData.properties.acceptance === "notAccepted",
)

// TEST: ghostText.abortedBeforeIssued
testEnvelopeStructure(
  "ghostText.abortedBeforeIssued",
  buildGhostTextAbortedEnvelope(mockState, ctx),
  "copilot/ghostText.abortedBeforeIssued",
)

// TEST: networking.cancelRequest
testEnvelopeStructure(
  "networking.cancelRequest",
  buildNetworkingCancelEnvelope(mockState, ctx),
  "copilot/networking.cancelRequest",
)
const netCancel = buildNetworkingCancelEnvelope(mockState, ctx)
assert(
  "has headerRequestId",
  typeof netCancel.data.baseData.properties.headerRequestId === "string",
)

// TEST: ghostText.accepted
ctx.displayedTimestamp = Date.now() - 1200
testEnvelopeStructure(
  "ghostText.accepted",
  buildGhostTextAcceptedEnvelope(mockState, ctx),
  "copilot/ghostText.accepted",
)
const accepted = buildGhostTextAcceptedEnvelope(mockState, ctx)
assert(
  "acceptance=accepted",
  accepted.data.baseData.properties.acceptance === "accepted",
)
assert(
  "timeSinceDisplayedMs ~ 1200",
  accepted.data.baseData.measurements!.timeSinceDisplayedMs >= 1100
    && accepted.data.baseData.measurements!.timeSinceDisplayedMs <= 1400,
)

// TEST: ghostText.rejected
ctx.displayedTimestamp = Date.now() - 900
testEnvelopeStructure(
  "ghostText.rejected",
  buildGhostTextRejectedEnvelope(mockState, ctx),
  "copilot/ghostText.rejected",
)
const rejected = buildGhostTextRejectedEnvelope(mockState, ctx)
assert(
  "acceptance=notAccepted",
  rejected.data.baseData.properties.acceptance === "notAccepted",
)

// TEST: ghostText.stillInCode
testEnvelopeStructure(
  "ghostText.stillInCode(15)",
  buildStillInCodeEnvelope(mockState, ctx, 15),
  "copilot/ghostText.stillInCode",
)
const sic = buildStillInCodeEnvelope(mockState, ctx, 15)
assert("timeout=15", sic.data.baseData.measurements!.timeout === 15)
assert(
  "has stillInCodeHeuristic",
  typeof sic.data.baseData.measurements!.stillInCodeHeuristic === "number",
)
assert(
  "has charEditDistance",
  typeof sic.data.baseData.measurements!.charEditDistance === "number",
)
assert(
  "has lexEditDistance",
  typeof sic.data.baseData.measurements!.lexEditDistance === "number",
)
assert(
  "has relativeLexEditDistance",
  typeof sic.data.baseData.measurements!.relativeLexEditDistance === "number",
)
assert(
  "has insertionOffset",
  typeof sic.data.baseData.measurements!.insertionOffset === "number",
)

const sic30 = buildStillInCodeEnvelope(mockState, ctx, 30)
assert(
  "stillInCode(30) timeout=30",
  sic30.data.baseData.measurements!.timeout === 30,
)

// TEST: getStillInCodeTimeouts
const timeouts = getStillInCodeTimeouts()
assert(
  "timeouts = [15000, 30000]",
  timeouts[0] === 15000 && timeouts[1] === 30000,
)

// TEST: capturedAfterAccepted (enhanced telemetry)
testEnvelopeStructure(
  "capturedAfterAccepted",
  buildCapturedAfterAcceptedEnvelope(mockState, ctx),
  "copilot/ghostText.capturedAfterAccepted",
  "3fdd7f28-937a-48c8-9a21-ba337db23bd1",
)
const capAccepted = buildCapturedAfterAcceptedEnvelope(mockState, ctx)
assert(
  "has clientCompletionId",
  typeof capAccepted.data.baseData.properties.clientCompletionId === "string",
)
assert(
  "compType=ghostText",
  capAccepted.data.baseData.properties.compType === "ghostText",
)
assert(
  "has terminationOffsetInCapturedCode",
  typeof capAccepted.data.baseData.measurements!.terminationOffsetInCapturedCode
    === "number",
)

// TEST: capturedAfterRejected (enhanced telemetry)
testEnvelopeStructure(
  "capturedAfterRejected",
  buildCapturedAfterRejectedEnvelope(mockState, ctx),
  "copilot/ghostText.capturedAfterRejected",
  "3fdd7f28-937a-48c8-9a21-ba337db23bd1",
)
const capRejected = buildCapturedAfterRejectedEnvelope(mockState, ctx)
assert(
  "has clientCompletionId",
  typeof capRejected.data.baseData.properties.clientCompletionId === "string",
)

// TEST: engine.prompt (enhanced telemetry)
testEnvelopeStructure(
  "engine.prompt",
  buildEnginePromptEnvelope(mockState, ctx),
  "copilot/engine.prompt",
  "3fdd7f28-937a-48c8-9a21-ba337db23bd1",
)
const prompt = buildEnginePromptEnvelope(mockState, ctx)
assert(
  "has completionTextJson",
  typeof prompt.data.baseData.properties.completionTextJson === "string",
)
assert("has choiceIndex=0", prompt.data.baseData.properties.choiceIndex === "0")

// TEST: engine.completion (enhanced telemetry)
testEnvelopeStructure(
  "engine.completion",
  buildEngineCompletionEnvelope(mockState, ctx),
  "copilot/engine.completion",
  "3fdd7f28-937a-48c8-9a21-ba337db23bd1",
)
const comp = buildEngineCompletionEnvelope(mockState, ctx)
assert(
  "has completionTextJson",
  typeof comp.data.baseData.properties.completionTextJson === "string",
)

// SUMMARY
console.log(`\n${"=".repeat(50)}`)
console.log(
  `RESULTS: ${passed} passed, ${failed} failed, ${passed + failed} total`,
)
if (failed === 0) {
  console.log("ALL TESTS PASSED!")
} else {
  console.log("SOME TESTS FAILED!")
  process.exit(1)
}
