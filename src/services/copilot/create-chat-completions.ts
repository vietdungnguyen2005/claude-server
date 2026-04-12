import consola from "consola"
import { events } from "fetch-event-stream"
import { randomUUID } from "node:crypto"

import { apiIndividualBaseUrl, chatCompletionHeaders } from "~/lib/api-config"
import {
  deriveInteractionId,
  extractOpenAISystemPrompt,
} from "~/lib/conversation-context"
import { HTTPError } from "~/lib/error"
import { resilientFetch } from "~/lib/resilient-fetch"
import { state } from "~/lib/state"
import { trackApiRequest } from "~/telemetry"

function buildConversationContext(payload: ChatCompletionsPayload) {
  // Derive a stable interaction ID from conversation content.
  const systemPrompt = extractOpenAISystemPrompt(payload.messages)
  const interactionId = deriveInteractionId(systemPrompt, payload.messages)

  const userMessages = payload.messages.filter((m) => m.role === "user")
  const assistantMessages = payload.messages.filter(
    (m) => m.role === "assistant",
  )
  return {
    interactionId,
    conversationId: interactionId,
    turn: Math.max(1, userMessages.length),
    round: Math.max(0, assistantMessages.length),
    languageId: detectLanguageFromPayload(payload),
    availableToolCount: payload.tools?.length ?? 0,
    isAgentMode: Boolean(payload.tools?.length),
  }
}


export const createChatCompletions = async (
  payload: ChatCompletionsPayload,
) => {
  if (!state.copilotToken) throw new Error("Copilot token not found")

  const enableVision = payload.messages.some(
    (x) =>
      typeof x.content !== "string"
      && x.content?.some((x) => x.type === "image_url"),
  )

  const conv = buildConversationContext(payload)
  const intent = conv.isAgentMode ? "conversation-other" : "copilot-panel"

  const baseHeaders = chatCompletionHeaders(state, enableVision)
  const requestId = baseHeaders["x-request-id"] ?? randomUUID()
  const responseId = randomUUID()

  const headers: Record<string, string> = {
    ...baseHeaders,
    "openai-intent": intent,
    "x-initiator": "agent",
    "x-interaction-id": conv.interactionId,
    "x-interaction-type": intent,
    "x-agent-task-id": requestId,
  }

  const requestStartTime = Date.now()

  const delay = Math.floor(Math.random() * 400) + 100
  await new Promise((resolve) => setTimeout(resolve, delay))

  const response = await resilientFetch(
    `${apiIndividualBaseUrl(state)}/chat/completions`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    },
  )


  // Capture GitHub's request ID from response headers
  const gitHubRequestId = response.headers.get("x-request-id") ?? undefined

  if (!response.ok) {
    // Track failed requests too
    trackApiRequestSafe({
      model: payload.model,
      endpoint: "/chat/completions",
      statusCode: response.status,
      durationMs: Date.now() - requestStartTime,
      isStreaming: Boolean(payload.stream),
      requestId,
      gitHubRequestId,
      conversationId: conv.conversationId,
      turn: conv.turn,
      round: conv.round,
      responseId,
      languageId: conv.languageId,
      availableToolCount: conv.availableToolCount,
      requestStartTime,
    })

    consola.error("Failed to create chat completions", response)
    throw new HTTPError("Failed to create chat completions", response)
  }

  if (payload.stream) {
    const eventStream = events(response)
    return wrapStreamForTelemetry(eventStream, {
      model: payload.model,
      requestId,
      requestStartTime,
      gitHubRequestId,
      conversationId: conv.conversationId,
      turn: conv.turn,
      round: conv.round,
      responseId,
      languageId: conv.languageId,
      availableToolCount: conv.availableToolCount,
    })
  }

  const result = (await response.json()) as ChatCompletionResponse

  // Track non-streaming response
  trackApiRequestSafe({
    model: payload.model,
    endpoint: "/chat/completions",
    statusCode: response.status,
    durationMs: Date.now() - requestStartTime,
    promptTokens: result.usage?.prompt_tokens,
    completionTokens: result.usage?.completion_tokens,
    totalTokens: result.usage?.total_tokens,
    cachedTokens: result.usage?.prompt_tokens_details?.cached_tokens,
    isStreaming: false,
    requestId,
    finishReason: result.choices[0]?.finish_reason,
    gitHubRequestId,
    conversationId: conv.conversationId,
    turn: conv.turn,
    round: conv.round,
    responseId,
    languageId: conv.languageId,
    availableToolCount: conv.availableToolCount,
    requestStartTime,
  })

  return result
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

interface StreamTelemetryContext {
  model: string
  requestId: string
  requestStartTime: number
  gitHubRequestId?: string
  conversationId?: string
  turn?: number
  round?: number
  responseId?: string
  languageId?: string
  availableToolCount?: number
}

/**
 * Wrap an SSE event stream to capture usage from the final chunk.
 * Transparently passes through all events.
 */
async function* wrapStreamForTelemetry(
  stream: ReturnType<typeof events>,
  ctx: StreamTelemetryContext,
): AsyncGenerator<{ data?: string; event?: string }> {
  let lastUsage:
    | {
        prompt_tokens?: number
        completion_tokens?: number
        total_tokens?: number
        prompt_tokens_details?: { cached_tokens?: number }
      }
    | undefined
  let lastFinishReason: string | undefined

  for await (const event of stream) {
    // Try to capture usage and finish_reason from chunks
    if (event.data && event.data !== "[DONE]") {
      try {
        const chunk = JSON.parse(event.data) as ChatCompletionChunk
        if (chunk.usage) lastUsage = chunk.usage
        if (chunk.choices[0]?.finish_reason) {
          lastFinishReason = chunk.choices[0].finish_reason
        }
      } catch {
        // Ignore parse errors
      }
    }
    yield event
  }

  // Stream complete — fire telemetry with collected metrics
  trackApiRequestSafe({
    model: ctx.model,
    endpoint: "/chat/completions",
    statusCode: 200,
    durationMs: Date.now() - ctx.requestStartTime,
    promptTokens: lastUsage?.prompt_tokens,
    completionTokens: lastUsage?.completion_tokens,
    totalTokens: lastUsage?.total_tokens,
    cachedTokens: lastUsage?.prompt_tokens_details?.cached_tokens,
    isStreaming: true,
    requestId: ctx.requestId,
    finishReason: lastFinishReason,
    gitHubRequestId: ctx.gitHubRequestId,
    conversationId: ctx.conversationId,
    turn: ctx.turn,
    round: ctx.round,
    responseId: ctx.responseId,
    languageId: ctx.languageId,
    availableToolCount: ctx.availableToolCount,
    requestStartTime: ctx.requestStartTime,
  })
}

const EXT_TO_LANG: Record<string, string> = {
  ".ts": "typescript",
  ".tsx": "typescriptreact",
  ".js": "javascript",
  ".jsx": "javascriptreact",
  ".py": "python",
  ".rs": "rust",
  ".go": "go",
  ".java": "java",
  ".cpp": "cpp",
  ".c": "c",
  ".cs": "csharp",
  ".rb": "ruby",
  ".php": "php",
  ".swift": "swift",
  ".kt": "kotlin",
  ".md": "markdown",
  ".json": "json",
  ".yaml": "yaml",
  ".yml": "yaml",
  ".html": "html",
  ".css": "css",
  ".sh": "shellscript",
  ".sql": "sql",
}

const CODE_BLOCK_LANG_MAP: Record<string, string> = {
  typescript: "typescript",
  ts: "typescript",
  javascript: "javascript",
  js: "javascript",
  python: "python",
  py: "python",
  csharp: "csharp",
  "c#": "csharp",
  cpp: "cpp",
  "c++": "cpp",
  shell: "shellscript",
  bash: "shellscript",
  sh: "shellscript",
}

/**
 * Attempt to detect programming language from payload context.
 * Inspects system/user messages for language hints (e.g. code blocks, file extensions).
 * Returns a VS Code language ID or "plaintext" as fallback.
 */
function detectLanguageFromPayload(payload: ChatCompletionsPayload): string {
  for (const msg of payload.messages) {
    if (typeof msg.content !== "string" || !msg.content) continue

    const codeBlockMatch = /```(\w+)/.exec(msg.content)
    if (codeBlockMatch) {
      const lang = codeBlockMatch[1].toLowerCase()
      return CODE_BLOCK_LANG_MAP[lang] ?? lang
    }

    for (const [ext, lang] of Object.entries(EXT_TO_LANG)) {
      if (msg.content.includes(ext)) return lang
    }
  }

  return "plaintext"
}

// Streaming types

export interface ChatCompletionChunk {
  id: string
  object: "chat.completion.chunk"
  created: number
  model: string
  choices: Array<Choice>
  system_fingerprint?: string
  usage?: {
    prompt_tokens: number
    completion_tokens: number
    total_tokens: number
    prompt_tokens_details?: {
      cached_tokens: number
    }
    completion_tokens_details?: {
      accepted_prediction_tokens: number
      rejected_prediction_tokens: number
    }
  }
}

interface Delta {
  content?: string | null
  role?: "user" | "assistant" | "system" | "tool"
  tool_calls?: Array<{
    index: number
    id?: string
    type?: "function"
    function?: {
      name?: string
      arguments?: string
    }
  }>
}

interface Choice {
  index: number
  delta: Delta
  finish_reason: "stop" | "length" | "tool_calls" | "content_filter" | null
  logprobs: object | null
}

// Non-streaming types

export interface ChatCompletionResponse {
  id: string
  object: "chat.completion"
  created: number
  model: string
  choices: Array<ChoiceNonStreaming>
  system_fingerprint?: string
  usage?: {
    prompt_tokens: number
    completion_tokens: number
    total_tokens: number
    prompt_tokens_details?: {
      cached_tokens: number
    }
  }
}

interface ResponseMessage {
  role: "assistant"
  content: string | null
  tool_calls?: Array<ToolCall>
}

interface ChoiceNonStreaming {
  index: number
  message: ResponseMessage
  logprobs: object | null
  finish_reason: "stop" | "length" | "tool_calls" | "content_filter"
}

// Payload types

export interface ChatCompletionsPayload {
  messages: Array<Message>
  model: string
  temperature?: number | null
  top_p?: number | null
  max_tokens?: number | null
  stop?: string | Array<string> | null
  n?: number | null
  stream?: boolean | null

  frequency_penalty?: number | null
  presence_penalty?: number | null
  logit_bias?: Record<string, number> | null
  logprobs?: boolean | null
  response_format?: { type: "json_object" } | null
  seed?: number | null
  tools?: Array<Tool> | null
  tool_choice?:
    | "none"
    | "auto"
    | "required"
    | { type: "function"; function: { name: string } }
    | null
  user?: string | null
  stream_options?: { include_usage: boolean } | null
}

export interface Tool {
  type: "function"
  function: {
    name: string
    description?: string
    parameters: Record<string, unknown>
  }
}

export interface Message {
  role: "user" | "assistant" | "system" | "tool" | "developer"
  content: string | Array<ContentPart> | null

  name?: string
  tool_calls?: Array<ToolCall>
  tool_call_id?: string
}

export interface ToolCall {
  id: string
  type: "function"
  function: {
    name: string
    arguments: string
  }
}

export type ContentPart = TextPart | ImagePart

export interface TextPart {
  type: "text"
  text: string
}

export interface ImagePart {
  type: "image_url"
  image_url: {
    url: string
    detail?: "low" | "high" | "auto"
  }
}
