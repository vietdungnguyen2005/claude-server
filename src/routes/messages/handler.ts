import type { Context } from "hono"

import consola from "consola"
import { stream as honoStream } from "hono/streaming"
import { streamSSE } from "hono/streaming"

import { awaitApproval } from "~/lib/approval"
import { HTTPError } from "~/lib/error"
import { checkRateLimit } from "~/lib/rate-limit"
import { state } from "~/lib/state"
import { getTokenCount } from "~/lib/tokenizer"
import { createAnthropicMessages } from "~/services/copilot/create-anthropic-messages"
import {
  createChatCompletions,
  type ChatCompletionChunk,
  type ChatCompletionResponse,
} from "~/services/copilot/create-chat-completions"

import {
  type AnthropicMessagesPayload,
  type AnthropicStreamState,
} from "./anthropic-types"
import {
  translateToAnthropic,
  translateToOpenAI,
} from "./non-stream-translation"
import {
  translateChunkToAnthropicEvents,
  translateErrorToAnthropicErrorEvent,
} from "./stream-translation"

/**
 * Default context window limit used when model info is unavailable.
 * Most Copilot models support at least 128k tokens.
 */
const DEFAULT_MAX_CONTEXT_TOKENS = 128_000

/**
 * Safety margin: reject when usage reaches this fraction of the limit.
 * Using 0.95 gives a 5% buffer to account for token counting inaccuracies.
 */
const CONTEXT_LIMIT_FRACTION = 0.95

/**
 * Timeout for individual stream chunk reads (3 minutes).
 * If no data arrives within this period, consider the stream stalled.
 */
const STREAM_READ_TIMEOUT_MS = 3 * 60 * 1000

/**
 * Check if a model supports the Anthropic native /v1/messages endpoint.
 * Uses the model's supported_endpoints from Copilot /models response if available,
 * otherwise falls back to checking if the model name starts with "claude-".
 */
function supportsAnthropicNative(modelName: string): boolean {
  // Strip date suffix for lookup (e.g. claude-sonnet-4-20250414 → claude-sonnet-4)
  // Strip trailing date suffix (8+ digits) from Claude model names.
  // Examples: claude-sonnet-4-20250414 → claude-sonnet-4
  //           claude-opus-4-5-20250414 → claude-opus-4-5
  //           claude-opus-4.5-20250414 → claude-opus-4.5
  const stripped = modelName.trim().replace(/^(claude-[\w.]+-[\d]+(?:[.-][\d]+)*)-\d{8,}$/, "$1")

  // Check models list for supported_endpoints (if available)
  const modelInfo = state.models?.data.find((m) => m.id === stripped)
  if (modelInfo) {
    const endpoints = (modelInfo as unknown as Record<string, unknown>)
      .supported_endpoints as Array<string> | undefined
    if (endpoints) {
      return endpoints.includes("/v1/messages")
    }
  }

  // Fallback: all Claude models on Copilot support /v1/messages (verified from dump)
  return stripped.startsWith("claude-")
}

export async function handleCompletion(c: Context) {
  await checkRateLimit(state)

  const anthropicPayload = await c.req.json<AnthropicMessagesPayload>()
  consola.info(`[handler] Incoming model: "${anthropicPayload.model}"`)

  if (state.manualApprove) {
    await awaitApproval()
  }

  // --- Route: Anthropic native pass-through for Claude models ---
  if (supportsAnthropicNative(anthropicPayload.model)) {
    return handleAnthropicPassthrough(c, anthropicPayload)
  }

  // --- Route: OpenAI translation for non-Claude models ---
  return handleOpenAITranslation(c, anthropicPayload)
}

/**
 * Pass-through handler: sends request directly to Copilot /v1/messages in Anthropic native format.
 * SSE events are piped directly to the client without translation.
 * This preserves full usage data (input_tokens, output_tokens, cache_read_input_tokens, etc.)
 * which is critical for Claude Code's auto-compact feature.
 */
async function handleAnthropicPassthrough(
  c: Context,
  anthropicPayload: AnthropicMessagesPayload,
) {
  consola.info("[handler] Using Anthropic native pass-through (/v1/messages)")

  // Pre-flight context window check
  const preflightError = await preflightContextCheck(c, anthropicPayload)
  if (preflightError) return preflightError

  const anthropicBeta = c.req.header("anthropic-beta")

  let result: Awaited<ReturnType<typeof createAnthropicMessages>>
  try {
    result = await createAnthropicMessages(anthropicPayload, {
      anthropicBeta: anthropicBeta ?? undefined,
    })
  } catch (error) {
    // If /v1/messages returns 400 "model is not supported", fall back to OpenAI translation.
    // This happens when Copilot lists a model with supported_endpoints=["/v1/messages"]
    // but the endpoint actually rejects it (e.g. claude-opus-4.5).
    if (error instanceof HTTPError && error.response.status === 400) {
      let errorBody: string | undefined
      try {
        errorBody = await error.response.clone().text()
      } catch {
        // body may already be consumed
      }
      if (errorBody && errorBody.toLowerCase().includes("model is not supported")) {
        consola.warn(
          `[handler] /v1/messages rejected model "${anthropicPayload.model}" (400: model not supported). ` +
          `Falling back to /chat/completions translation path.`,
        )
        return handleOpenAITranslation(c, anthropicPayload)
      }
    }
    throw error
  }

  if (result.type === "json") {
    // Non-streaming: pass through JSON directly
    consola.debug("[handler] Anthropic non-streaming response (pass-through)")
    // Forward x-request-id from upstream
    const upstreamRequestId = result.response.headers.get("x-request-id")
    if (upstreamRequestId) {
      c.header("x-request-id", upstreamRequestId)
    }
    return c.json(result.data as Record<string, unknown>)
  }

  // Streaming: pipe raw SSE body directly to client
  consola.debug("[handler] Anthropic streaming response (pass-through)")

  // Set SSE-required headers
  c.header("content-type", "text/event-stream")
  c.header("cache-control", "no-cache")
  c.header("connection", "keep-alive")
  // Forward x-request-id from upstream (SDK may use it)
  const upstreamRequestId = result.response.headers.get("x-request-id")
  if (upstreamRequestId) {
    c.header("x-request-id", upstreamRequestId)
  }

  return honoStream(c, async (s) => {
    const reader = result.body.getReader()
    try {
      while (true) {
        const { done, value } = await Promise.race([
          reader.read(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`Stream read timed out after ${STREAM_READ_TIMEOUT_MS}ms`)), STREAM_READ_TIMEOUT_MS)
          ),
        ])
        if (done) break
        await s.write(value)
      }
    } catch (error) {
      consola.error("[handler] Stream pass-through error:", error)
    } finally {
      try { reader.cancel() } catch { /* ignore cancel errors */ }
      reader.releaseLock()
    }
  })
}

/**
 * OpenAI translation handler: translates Anthropic → OpenAI → Copilot → back to Anthropic.
 * Used for non-Claude models that don't support /v1/messages.
 */
async function handleOpenAITranslation(
  c: Context,
  anthropicPayload: AnthropicMessagesPayload,
) {
  consola.info("[handler] Using OpenAI translation path (/chat/completions)")

  const openAIPayload = translateToOpenAI(anthropicPayload)
  consola.debug(
    "Translated OpenAI request payload:",
    JSON.stringify(openAIPayload),
  )

  // Pre-flight context window check
  const preflightError = await preflightContextCheck(c, anthropicPayload)
  if (preflightError) return preflightError

  const response = await createChatCompletions(openAIPayload)

  if (isNonStreaming(response)) {
    consola.debug(
      "Non-streaming response from Copilot:",
      JSON.stringify(response).slice(-400),
    )
    const anthropicResponse = translateToAnthropic(response)
    consola.debug(
      "Translated Anthropic response:",
      JSON.stringify(anthropicResponse),
    )
    return c.json(anthropicResponse)
  }

  consola.debug("Streaming response from Copilot")
  return streamSSE(c, async (stream) => {
    const streamState: AnthropicStreamState = {
      messageStartSent: false,
      contentBlockIndex: 0,
      contentBlockOpen: false,
      toolCalls: {},
    }

    try {
      for await (const rawEvent of response) {
        consola.debug("Copilot raw stream event:", JSON.stringify(rawEvent))
        if (rawEvent.data === "[DONE]") {
          break
        }

        if (!rawEvent.data) {
          continue
        }

        const chunk = JSON.parse(rawEvent.data) as ChatCompletionChunk
        const events = translateChunkToAnthropicEvents(chunk, streamState)

        for (const event of events) {
          consola.debug("Translated Anthropic event:", JSON.stringify(event))
          await stream.writeSSE({
            event: event.type,
            data: JSON.stringify(event),
          })
        }
      }
    } catch (streamError) {
      consola.error("Error during streaming:", streamError)

      // Close any open content blocks before sending error event.
      // Without this, Claude Code sees an unclosed content_block_start
      // followed by an error, and treats it as an incomplete stream
      // (triggering unnecessary non-streaming fallback retries).
      if (streamState.contentBlockOpen) {
        await stream.writeSSE({
          event: "content_block_stop",
          data: JSON.stringify({
            type: "content_block_stop",
            index: streamState.contentBlockIndex,
          }),
        })
      }

      const errorEvent = await translateErrorToAnthropicErrorEvent(streamError)
      await stream.writeSSE({
        event: errorEvent.type,
        data: JSON.stringify(errorEvent),
      })
    }
  })
}

/**
 * Pre-flight context window check.
 * Returns a Response if the prompt exceeds the context window, or undefined to continue.
 */
async function preflightContextCheck(
  c: Context,
  anthropicPayload: AnthropicMessagesPayload,
): Promise<Response | undefined> {
  try {
    const openAIPayload = translateToOpenAI(anthropicPayload)
    const selectedModel = state.models?.data.find(
      (m) => m.id === openAIPayload.model,
    )

    const maxContextTokens =
      selectedModel?.capabilities?.limits?.max_context_window_tokens ??
      DEFAULT_MAX_CONTEXT_TOKENS
    const threshold = Math.floor(maxContextTokens * CONTEXT_LIMIT_FRACTION)

    const tokenCount = await getTokenCount(
      openAIPayload,
      selectedModel ?? {
        id: openAIPayload.model,
        name: openAIPayload.model,
        object: "model",
        version: "1.0",
        model_picker_enabled: false,
        preview: false,
        vendor: "unknown",
        capabilities: {
          family: "unknown",
          limits: { max_context_window_tokens: DEFAULT_MAX_CONTEXT_TOKENS },
          object: "model_capabilities",
          supports: {},
          tokenizer: "o200k_base",
          type: "chat",
        },
      },
    )

    const totalTokens = tokenCount.input + tokenCount.output
    consola.debug(
      `[pre-flight] tokens: ${totalTokens} / ${maxContextTokens} (threshold: ${threshold})`,
    )

    if (totalTokens > threshold) {
      const errorMessage = `prompt is too long: ${totalTokens} tokens exceeds context window of ${maxContextTokens} tokens`
      consola.warn(`[pre-flight] Context window exceeded: ${errorMessage}`)

      return c.json(
        {
          type: "error",
          error: {
            type: "invalid_request_error",
            message: errorMessage,
          },
        },
        400,
      )
    }
  } catch (tokenError) {
    // Token counting failed — don't block the request, let Copilot API handle it
    consola.warn("[pre-flight] Token counting failed, skipping check:", tokenError)
  }

  return undefined
}

const isNonStreaming = (
  response: Awaited<ReturnType<typeof createChatCompletions>>,
): response is ChatCompletionResponse => Object.hasOwn(response, "choices")
