/* eslint-disable complexity, @typescript-eslint/no-unnecessary-condition, @typescript-eslint/no-floating-promises, no-irregular-whitespace, @typescript-eslint/no-unsafe-argument */
/**
 * Integration test script for copilot-api server.
 *
 * Usage:
 *   1. Start the server: bun run dev
 *   2. Run this script:  bun run test-integration.ts
 *
 * No mitmproxy needed Ã¢â‚¬â€œ talks directly to localhost.
 */

const BASE_URL = process.env.BASE_URL ?? "http://localhost:4141"

// Ã¢â€â‚¬Ã¢â€â‚¬ Helpers Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

interface TestResult {
  name: string
  pass: boolean
  detail?: string
}

const results: Array<TestResult> = []

function record(name: string, pass: boolean, detail?: string) {
  results.push({ name, pass, detail })
  const tag = pass ? "\x1b[32mPASS\x1b[0m" : "\x1b[31mFAIL\x1b[0m"
  const extra = detail ? `  Ã¢â€ â€™ ${detail}` : ""
  console.log(`  [${tag}] ${name}${extra}`)
}

async function safeFetch(
  url: string,
  init?: RequestInit,
): Promise<Response | null> {
  try {
    return await fetch(url, init)
  } catch {
    return null
  }
}

// Ã¢â€â‚¬Ã¢â€â‚¬ 1. Health check Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

async function testHealthCheck() {
  const res = await safeFetch(BASE_URL)
  if (!res) {
    record("Health check (GET /)", false, "Connection refused")
    return
  }
  const text = await res.text()
  record(
    "Health check (GET /)",
    res.ok && text.toLowerCase().includes("server running"),
    `status=${res.status} body="${text.slice(0, 80)}"`,
  )
}

// Ã¢â€â‚¬Ã¢â€â‚¬ 2. Models list Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

async function testModelsList() {
  const res = await safeFetch(`${BASE_URL}/v1/models`)
  if (!res) {
    record("GET /v1/models", false, "Connection refused")
    return
  }

  if (!res.ok) {
    const text = await res.text()
    record(
      "GET /v1/models",
      false,
      `status=${res.status} body=${text.slice(0, 120)}`,
    )
    return
  }

  const json = (await res.json()) as {
    object?: string
    data?: Array<{ id: string; object?: string }>
  }

  const hasListObject = json.object === "list"
  const hasData = Array.isArray(json.data) && json.data.length > 0
  const firstValid = json.data?.[0]?.id && json.data[0].object === "model"

  record(
    "GET /v1/models Ã¢â‚¬â€œ format",
    hasListObject && hasData && Boolean(firstValid),
    `object="${json.object}" models=${json.data?.length ?? 0} first="${json.data?.[0]?.id}"`,
  )
}

// Ã¢â€â‚¬Ã¢â€â‚¬ 3. Chat completion (non-streaming) Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

async function testChatCompletion() {
  const body = {
    model: "gpt-4o",
    messages: [{ role: "user", content: "Say only the word 'pong'." }],
    max_tokens: 32,
    stream: false,
  }

  const res = await safeFetch(`${BASE_URL}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

  if (!res) {
    record(
      "POST /v1/chat/completions (non-stream)",
      false,
      "Connection refused",
    )
    return
  }

  if (!res.ok) {
    const text = await res.text()
    record(
      "POST /v1/chat/completions (non-stream)",
      false,
      `status=${res.status} body=${text.slice(0, 200)}`,
    )
    return
  }

  const json = (await res.json()) as {
    id?: string
    object?: string
    model?: string
    choices?: Array<{
      index?: number
      message?: { role?: string; content?: string | null }
      finish_reason?: string | null
    }>
    usage?: {
      prompt_tokens?: number
      completion_tokens?: number
      total_tokens?: number
    }
  }

  const checks = {
    hasId: typeof json.id === "string" && json.id.length > 0,
    hasChoices: Array.isArray(json.choices) && json.choices.length > 0,
    messageOk:
      json.choices?.[0]?.message?.role === "assistant"
      && typeof json.choices[0].message.content === "string",
    hasFinishReason: typeof json.choices?.[0]?.finish_reason === "string",
  }

  const allOk = Object.values(checks).every(Boolean)

  record(
    "POST /v1/chat/completions (non-stream) Ã¢â‚¬â€œ format",
    allOk,
    `id=${json.id} model=${json.model} choices=${json.choices?.length} `
      + `content="${json.choices?.[0]?.message?.content?.slice(0, 60)}" `
      + `finish=${json.choices?.[0]?.finish_reason}`,
  )

  // Usage sub-check
  if (json.usage) {
    const usageOk =
      typeof json.usage.prompt_tokens === "number"
      && typeof json.usage.completion_tokens === "number"
      && typeof json.usage.total_tokens === "number"
    record(
      "POST /v1/chat/completions Ã¢â‚¬â€œ usage field",
      usageOk,
      `prompt=${json.usage.prompt_tokens} completion=${json.usage.completion_tokens} total=${json.usage.total_tokens}`,
    )
  } else {
    record("POST /v1/chat/completions Ã¢â‚¬â€œ usage field", false, "missing")
  }
}

// Ã¢â€â‚¬Ã¢â€â‚¬ 4. Chat completion (streaming) Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

async function testChatCompletionStreaming() {
  const body = {
    model: "gpt-4o",
    messages: [{ role: "user", content: "Say only the word 'pong'." }],
    max_tokens: 32,
    stream: true,
  }

  const res = await safeFetch(`${BASE_URL}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })

  if (!res) {
    record("POST /v1/chat/completions (stream)", false, "Connection refused")
    return
  }

  if (!res.ok) {
    const text = await res.text()
    record(
      "POST /v1/chat/completions (stream)",
      false,
      `status=${res.status} body=${text.slice(0, 200)}`,
    )
    return
  }

  // Verify SSE content-type
  const ct = res.headers.get("content-type") ?? ""
  const isSSE = ct.includes("text/event-stream")
  record(
    "Streaming Ã¢â‚¬â€œ Content-Type is text/event-stream",
    isSSE,
    `content-type="${ct}"`,
  )

  // Read the SSE body
  const rawText = await res.text()
  const lines = rawText.split("\n").filter((l) => l.startsWith("data: "))

  const chunks: Array<{
    id?: string
    object?: string
    model?: string
    choices?: Array<{
      delta?: { content?: string | null; role?: string }
      finish_reason?: string | null
    }>
  }> = []
  let hasDone = false

  for (const line of lines) {
    const payload = line.slice("data: ".length).trim()
    if (payload === "[DONE]") {
      hasDone = true
      continue
    }
    try {
      chunks.push(JSON.parse(payload))
    } catch {
      // ignore malformed
    }
  }

  record(
    "Streaming Ã¢â‚¬â€œ received chunks",
    chunks.length > 0,
    `count=${chunks.length}`,
  )

  record("Streaming Ã¢â‚¬â€œ ends with [DONE]", hasDone)

  if (chunks.length > 0) {
    // Find first chunk that has a delta (skip initial prompt_filter_results chunk)
    const chunkWithDelta = chunks.find(
      (c) => c.choices && c.choices.length > 0 && c.choices[0].delta,
    )
    const hasDelta = Boolean(chunkWithDelta)
    const deltaStr =
      chunkWithDelta?.choices?.[0]?.delta ?
        JSON.stringify(chunkWithDelta.choices[0].delta).slice(0, 80)
      : "none"
    record(
      "Streaming Ã¢â‚¬â€œ chunk has delta field",
      hasDelta,
      `delta=${deltaStr}`,
    )

    // Check that at least one chunk has content
    const hasContent = chunks.some(
      (c) => typeof c.choices?.[0]?.delta?.content === "string",
    )
    record("Streaming Ã¢â‚¬â€œ at least one content delta", hasContent)

    // Check last chunk has finish_reason
    const last = chunks.at(-1)
    const hasFinish = typeof last?.choices?.[0]?.finish_reason === "string"
    record(
      "Streaming Ã¢â‚¬â€œ last chunk has finish_reason",
      hasFinish,
      `finish_reason="${last?.choices?.[0]?.finish_reason}"`,
    )
  }
}

// Ã¢â€â‚¬Ã¢â€â‚¬ 5. Anthropic /v1/messages (non-streaming) Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

async function testAnthropicMessages() {
  const body = {
    model: "claude-sonnet-4-20250514",
    messages: [{ role: "user", content: "Say only the word 'pong'." }],
    max_tokens: 32,
    stream: false,
  }

  const res = await safeFetch(`${BASE_URL}/v1/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": "dummy",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  })

  if (!res) {
    record("POST /v1/messages (Anthropic)", false, "Connection refused")
    return
  }

  if (!res.ok) {
    const text = await res.text()
    record(
      "POST /v1/messages (Anthropic)",
      false,
      `status=${res.status} body=${text.slice(0, 200)}`,
    )
    return
  }

  const json = (await res.json()) as {
    id?: string
    type?: string
    role?: string
    model?: string
    content?: Array<{ type?: string; text?: string }>
    stop_reason?: string | null
    usage?: { input_tokens?: number; output_tokens?: number }
  }

  const checks = {
    hasId: typeof json.id === "string",
    typeOk: json.type === "message",
    roleOk: json.role === "assistant",
    hasContent:
      Array.isArray(json.content)
      && json.content.length > 0
      && json.content[0].type === "text"
      && typeof json.content[0].text === "string",
  }

  const allOk = Object.values(checks).every(Boolean)

  record(
    "POST /v1/messages (Anthropic) Ã¢â‚¬â€œ format",
    allOk,
    `id=${json.id} type=${json.type} role=${json.role} `
      + `content="${json.content?.[0]?.text?.slice(0, 60)}" stop=${json.stop_reason}`,
  )

  // Usage sub-check
  if (json.usage) {
    const usageOk =
      typeof json.usage.input_tokens === "number"
      && typeof json.usage.output_tokens === "number"
    record(
      "POST /v1/messages (Anthropic) Ã¢â‚¬â€œ usage",
      usageOk,
      `input=${json.usage.input_tokens} output=${json.usage.output_tokens}`,
    )
  }
}

// Ã¢â€â‚¬Ã¢â€â‚¬ 6. Anthropic /v1/messages (streaming) Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

async function testAnthropicMessagesStreaming() {
  const body = {
    model: "claude-sonnet-4-20250514",
    messages: [{ role: "user", content: "Say only the word 'pong'." }],
    max_tokens: 32,
    stream: true,
  }

  const res = await safeFetch(`${BASE_URL}/v1/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": "dummy",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  })

  if (!res) {
    record("POST /v1/messages (Anthropic stream)", false, "Connection refused")
    return
  }

  if (!res.ok) {
    const text = await res.text()
    record(
      "POST /v1/messages (Anthropic stream)",
      false,
      `status=${res.status} body=${text.slice(0, 200)}`,
    )
    return
  }

  const ct = res.headers.get("content-type") ?? ""
  const isSSE = ct.includes("text/event-stream")
  record("Anthropic stream Ã¢â‚¬â€œ Content-Type", isSSE, `"${ct}"`)

  const rawText = await res.text()
  const lines = rawText.split("\n")

  // Anthropic SSE format: "event: <type>\ndata: <json>"
  const events: Array<{ event: string; data: unknown }> = []
  let currentEvent = ""

  for (const line of lines) {
    if (line.startsWith("event: ")) {
      currentEvent = line.slice("event: ".length).trim()
    } else if (line.startsWith("data: ") && currentEvent) {
      const payload = line.slice("data: ".length).trim()
      try {
        events.push({ event: currentEvent, data: JSON.parse(payload) })
      } catch {
        events.push({ event: currentEvent, data: payload })
      }
      currentEvent = ""
    }
  }

  record(
    "Anthropic stream Ã¢â‚¬â€œ received SSE events",
    events.length > 0,
    `count=${events.length}`,
  )

  // Check for expected event types
  const eventTypes = [...new Set(events.map((e) => e.event))]
  const hasMessageStart = eventTypes.includes("message_start")
  const hasDelta = eventTypes.includes("content_block_delta")
  const hasMessageStop = eventTypes.includes("message_stop")

  record(
    "Anthropic stream Ã¢â‚¬â€œ event lifecycle",
    hasMessageStart && hasMessageStop,
    `types=[${eventTypes.join(", ")}]`,
  )

  if (hasDelta) {
    const deltas = events.filter(
      (e) => e.event === "content_block_delta",
    ) as Array<{
      event: string
      data: { delta?: { type?: string; text?: string } }
    }>
    const hasText = deltas.some(
      (d) =>
        d.data?.delta?.type === "text_delta"
        && typeof d.data.delta.text === "string",
    )
    record("Anthropic stream Ã¢â‚¬â€œ text deltas present", hasText)
  }
}

// Ã¢â€â‚¬Ã¢â€â‚¬ Runner Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

async function main() {
  console.log(`\nÃ°Å¸â€â€” Testing server at ${BASE_URL}\n`)

  // Quick connectivity check
  const probe = await safeFetch(BASE_URL)
  if (!probe) {
    console.log(
      "\x1b[31mÃ¢Å“â€” Cannot connect to server. Is it running? (bun run dev)\x1b[0m\n",
    )
    process.exit(1)
  }

  console.log("Ã¢â€â‚¬Ã¢â€â‚¬ Health Ã¢â€â‚¬Ã¢â€â‚¬")
  await testHealthCheck()

  console.log("\nÃ¢â€â‚¬Ã¢â€â‚¬ Models Ã¢â€â‚¬Ã¢â€â‚¬")
  await testModelsList()

  console.log(
    "\nÃ¢â€â‚¬Ã¢â€â‚¬ Chat Completions (non-streaming) Ã¢â€â‚¬Ã¢â€â‚¬",
  )
  await testChatCompletion()

  console.log(
    "\nÃ¢â€â‚¬Ã¢â€â‚¬ Chat Completions (streaming / SSE) Ã¢â€â‚¬Ã¢â€â‚¬",
  )
  await testChatCompletionStreaming()

  console.log(
    "\nÃ¢â€â‚¬Ã¢â€â‚¬ Anthropic /v1/messages (non-streaming) Ã¢â€â‚¬Ã¢â€â‚¬",
  )
  await testAnthropicMessages()

  console.log(
    "\nÃ¢â€â‚¬Ã¢â€â‚¬ Anthropic /v1/messages (streaming) Ã¢â€â‚¬Ã¢â€â‚¬",
  )
  await testAnthropicMessagesStreaming()

  // Summary
  const passed = results.filter((r) => r.pass).length
  const failed = results.filter((r) => !r.pass).length
  const total = results.length

  console.log(
    "\nÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢Â",
  )
  console.log(
    `  Total: ${total}  |  \x1b[32mPASS: ${passed}\x1b[0m  |  \x1b[31mFAIL: ${failed}\x1b[0m`,
  )
  console.log(
    "Ã¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢Â\n",
  )

  process.exit(failed > 0 ? 1 : 0)
}

main()
