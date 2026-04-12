import consola from "consola"
import { randomUUID } from "node:crypto"

import { anthropicMessagesHeaders, apiIndividualBaseUrl } from "~/lib/api-config"
import {
  deriveInteractionId,
  extractSystemPrompt,
} from "~/lib/conversation-context"
import { HTTPError } from "~/lib/error"
import { resilientFetch } from "~/lib/resilient-fetch"
import { state } from "~/lib/state"
import { trackApiRequest } from "~/telemetry"

import type { AnthropicMessagesPayload } from "~/routes/messages/anthropic-types"

/**
 * Strip date suffixes from model names (e.g. claude-sonnet-4-20250414 → claude-sonnet-4).
 * Keeps version suffixes like .6 or .5 intact.
 */
function translateModelName(model: string): string {
  const trimmed = model.trim()
  // Strip trailing date suffix (8+ digits) from Claude model names.
  // Examples: claude-sonnet-4-20250414 → claude-sonnet-4
  //           claude-opus-4-5-20250414 → claude-opus-4-5
  //           claude-opus-4.5-20250414 → claude-opus-4.5
  const stripped = trimmed.replace(/^(claude-[\w.]+-[\d]+(?:[.-][\d]+)*)-\d{8,}$/, "$1")
  if (stripped !== model) {
    consola.debug(`[anthropic-passthrough] model name: "${model}" → "${stripped}"`)
  }
  return stripped
}

/**
 * Detect if any message contains an image (base64 encoded).
 */
function hasVisionContent(payload: AnthropicMessagesPayload): boolean {
  return payload.messages.some(
    (m) =>
      Array.isArray(m.content)
      && m.content.some((block) => block.type === "image"),
  )
}

/**
 * Safe wrapper for telemetry tracking — never throws
 */
function trackApiRequestSafe(
  metrics: Parameters<typeof trackApiRequest>[1],
): void {
  try {
    trackApiRequest(state, metrics)
  } catch {
    // Never let telemetry break API flow
  }
}

/**
 * Strip experimental beta fields from tools that Copilot API may reject with 400,
 * and convert Anthropic built-in tools (e.g. web_search_20250305) to custom tool
 * format that Copilot's /v1/messages proxy accepts.
 *
 * Claude Code sends web_search as a built-in tool type, but Copilot API only
 * supports custom (name + input_schema) tools. Converting to custom format allows
 * the model to still invoke web_search, and Claude Code executes it client-side.
 */
function stripBetaFieldsFromTools(
  tools: AnthropicMessagesPayload["tools"],
): AnthropicMessagesPayload["tools"] {
  if (!tools) return tools
  return tools.map((tool) => {
    const rawTool = tool as unknown as Record<string, unknown>

    // Detect Anthropic built-in tools — they have a "type" field (e.g. "web_search_20250305")
    // while custom tools only have "name" + "input_schema".
    if (rawTool.type && typeof rawTool.type === "string") {
      const toolType = rawTool.type as string

      if (toolType.startsWith("web_search")) {
        consola.debug(`[anthropic-passthrough] Converting built-in "${toolType}" → custom tool`)
        return {
          name: (rawTool.name as string) || "web_search",
          description: "Search the web for real-time information.",
          input_schema: {
            type: "object",
            properties: {
              query: { type: "string", description: "The search query" },
            },
            required: ["query"],
          },
        } as unknown as typeof tool
      }

      // Other unknown built-in tools — filter out to avoid 400
      consola.warn(`[anthropic-passthrough] Removing unsupported built-in tool: "${toolType}"`)
      return null
    }

    // Custom tools: shallow copy, then remove experimental 1P-only fields
    // that cause 400 on non-Anthropic proxies like Copilot
    const { ...cleaned } = rawTool
    delete cleaned.strict
    delete cleaned.eager_input_streaming
    delete cleaned.defer_loading
    return cleaned as unknown as typeof tool
  }).filter(Boolean) as NonNullable<AnthropicMessagesPayload["tools"]>
}

/**
 * Build a clean outgoing payload for Copilot /v1/messages.
 * - Translates model name (strip date suffix)
 * - Strips experimental beta fields from tools
 * - Removes unknown top-level fields Copilot may reject
 */
function buildOutgoingPayload(
  payload: AnthropicMessagesPayload,
  model: string,
): Record<string, unknown> {
  // Start with a clean payload containing only known Anthropic API fields
  const out: Record<string, unknown> = {
    model,
    messages: payload.messages,
    max_tokens: payload.max_tokens,
    stream: payload.stream,
  }

  // Optional standard fields — only include if present
  if (payload.system !== undefined) out.system = payload.system
  if (payload.metadata !== undefined) out.metadata = payload.metadata
  if (payload.stop_sequences !== undefined) out.stop_sequences = payload.stop_sequences
  if (payload.temperature !== undefined) out.temperature = payload.temperature
  if (payload.top_p !== undefined) out.top_p = payload.top_p
  if (payload.top_k !== undefined) out.top_k = payload.top_k
  if (payload.tool_choice !== undefined) out.tool_choice = payload.tool_choice
  if (payload.thinking !== undefined) out.thinking = payload.thinking
  if (payload.service_tier !== undefined) out.service_tier = payload.service_tier

  // Strip beta fields from tools
  if (payload.tools !== undefined) {
    out.tools = stripBetaFieldsFromTools(payload.tools)
  }

  return out
}

/**
 * Call the Copilot API /v1/messages endpoint directly with Anthropic native format.
 *
 * This avoids the OpenAI translation layer and returns native Anthropic SSE events,
 * which include proper usage data (input_tokens, output_tokens, cache_read_input_tokens, etc.)
 * needed for Claude Code's auto-compact feature.
 *
 * For streaming requests, returns a ReadableStream of the raw response body.
 * For non-streaming requests, returns the parsed JSON response.
 */
export async function createAnthropicMessages(
  payload: AnthropicMessagesPayload,
  options?: { anthropicBeta?: string },
): Promise<
  | { type: "stream"; body: ReadableStream<Uint8Array>; response: Response }
  | { type: "json"; data: unknown; response: Response }
> {
  if (!state.copilotToken) throw new Error("Copilot token not found")

  const enableVision = hasVisionContent(payload)

  // Strip date suffix from model name for Copilot API compatibility
  const model = translateModelName(payload.model)

  const requestId = randomUUID()
  const responseId = randomUUID()

  // Derive a stable interaction ID from conversation content.
  // All requests in the same conversation share the same system prompt + first user message,
  // so they get the same interaction ID → GitHub counts them as ONE premium interaction.
  const systemPrompt = extractSystemPrompt(payload.system)
  const interactionId = deriveInteractionId(systemPrompt, payload.messages)

  // Determine intent from payload context
  const isAgentMode = Boolean(payload.tools?.length)
  const intent = isAgentMode ? "conversation-agent" : "conversation-panel"

  const baseHeaders = anthropicMessagesHeaders(state, {
    anthropicBeta: options?.anthropicBeta,
    vision: enableVision,
  })

  const headers: Record<string, string> = {
    ...baseHeaders,
    "openai-intent": intent,
    "x-initiator": "agent",
    "x-interaction-id": interactionId,
    "x-interaction-type": intent,
    "x-agent-task-id": requestId,
    "x-request-id": requestId,
  }

  const requestStartTime = Date.now()

  // Random delay to avoid pattern detection (same as createChatCompletions)
  const delay = Math.floor(Math.random() * 400) + 100
  await new Promise((resolve) => setTimeout(resolve, delay))

  // Build a clean outgoing payload with translated model name and stripped beta fields
  const outPayload = buildOutgoingPayload(payload, model)

  const response = await resilientFetch(
    `${apiIndividualBaseUrl(state)}/v1/messages`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(outPayload),
    },
  )

  const gitHubRequestId = response.headers.get("x-request-id") ?? undefined

  if (!response.ok) {
    trackApiRequestSafe({
      model,
      endpoint: "/v1/messages",
      statusCode: response.status,
      durationMs: Date.now() - requestStartTime,
      isStreaming: Boolean(payload.stream),
      requestId,
      gitHubRequestId,
      conversationId: interactionId,
      responseId,
      requestStartTime,
    })

    consola.error("Failed to create anthropic messages", response.status)
    throw new HTTPError("Failed to create anthropic messages", response)
  }

  if (payload.stream) {
    if (!response.body) {
      throw new Error("Streaming response has no body")
    }

    // For streaming, we'll track telemetry in the handler after stream completes
    // Return raw body for pass-through
    return { type: "stream", body: response.body, response }
  }

  // Non-streaming response
  const data = await response.json()

  // Track telemetry for non-streaming
  const usage = (data as Record<string, unknown>).usage as
    | {
        input_tokens?: number
        output_tokens?: number
        cache_creation_input_tokens?: number
        cache_read_input_tokens?: number
      }
    | undefined

  trackApiRequestSafe({
    model,
    endpoint: "/v1/messages",
    statusCode: response.status,
    durationMs: Date.now() - requestStartTime,
    promptTokens: usage?.input_tokens,
    completionTokens: usage?.output_tokens,
    cachedTokens: usage?.cache_read_input_tokens,
    isStreaming: false,
    requestId,
    gitHubRequestId,
    conversationId: interactionId,
    responseId,
    requestStartTime,
  })

  return { type: "json", data, response }
}
