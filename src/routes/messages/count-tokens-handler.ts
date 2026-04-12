import type { Context } from "hono"

import consola from "consola"

import { state } from "~/lib/state"
import { getTokenCount } from "~/lib/tokenizer"

import { type AnthropicMessagesPayload } from "./anthropic-types"
import { translateToOpenAI } from "./non-stream-translation"

/**
 * Strip trailing date suffix (8+ digits) from Claude model names.
 * Examples: claude-sonnet-4-20250414 → claude-sonnet-4
 *           claude-opus-4-5-20250414 → claude-opus-4-5
 */
function normalizeModelName(model: string): string {
  return model.trim().replace(/^(claude-[\w.]+-[\d]+(?:[.-][\d]+)*)-\d{8,}$/, "$1")
}

/**
 * Handles token counting for Anthropic messages
 */
export async function handleCountTokens(c: Context) {
  try {
    const anthropicBeta = c.req.header("anthropic-beta")

    const anthropicPayload = await c.req.json<AnthropicMessagesPayload>()

    const openAIPayload = translateToOpenAI(anthropicPayload)

    // Normalize model name (strip date suffix) before looking up in models list
    const normalizedModel = normalizeModelName(anthropicPayload.model)

    // Try exact match first, then normalized match
    const selectedModel =
      state.models?.data.find((model) => model.id === normalizedModel) ??
      state.models?.data.find((model) => model.id === anthropicPayload.model)

    if (!selectedModel) {
      consola.warn(
        `[count_tokens] Model not found: "${anthropicPayload.model}" (normalized: "${normalizedModel}"). ` +
        `Available: ${state.models?.data.map((m) => m.id).join(", ")}`,
      )
      return c.json({
        input_tokens: 1,
      })
    }

    const tokenCount = await getTokenCount(openAIPayload, selectedModel)

    if (anthropicPayload.tools && anthropicPayload.tools.length > 0) {
      let mcpToolExist = false
      if (anthropicBeta?.startsWith("claude-code")) {
        mcpToolExist = anthropicPayload.tools.some((tool) =>
          tool.name.startsWith("mcp__"),
        )
      }
      if (!mcpToolExist) {
        if (normalizedModel.startsWith("claude")) {
          // https://docs.anthropic.com/en/docs/agents-and-tools/tool-use/overview#pricing
          tokenCount.input = tokenCount.input + 346
        } else if (normalizedModel.startsWith("grok")) {
          tokenCount.input = tokenCount.input + 480
        }
      }
    }

    let finalTokenCount = tokenCount.input + tokenCount.output
    if (normalizedModel.startsWith("claude")) {
      finalTokenCount = Math.round(finalTokenCount * 1.15)
    } else if (normalizedModel.startsWith("grok")) {
      finalTokenCount = Math.round(finalTokenCount * 1.03)
    }

    consola.info(`[count_tokens] model="${normalizedModel}" tokens=${finalTokenCount}`)

    return c.json({
      input_tokens: finalTokenCount,
    })
  } catch (error) {
    consola.error("Error counting tokens:", error)
    return c.json({
      input_tokens: 1,
    })
  }
}
