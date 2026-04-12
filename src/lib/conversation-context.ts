import { createHash, randomUUID } from "node:crypto"

import consola from "consola"

/**
 * Generate a deterministic interaction ID from conversation content.
 *
 * The MITM dump shows that the real VS Code Copilot Chat extension reuses
 * the SAME x-interaction-id across ALL requests within one conversation.
 * GitHub counts premium interactions per unique interaction ID, so generating
 * a new UUID per request burns quota extremely fast (especially with 3x
 * multiplier models like claude-opus-4.6).
 *
 * Strategy: hash the system prompt + first user message to produce a stable
 * UUID v4-shaped ID. All requests in the same conversation (including
 * tool-use follow-ups) share the same system prompt + first user message,
 * so they'll get the same interaction ID.
 */
export function deriveInteractionId(
  systemPrompt: string | undefined,
  messages: Array<{ role: string; content: unknown }>,
): string {
  // Extract the first user message content for hashing
  const firstUserMsg = messages.find((m) => m.role === "user")
  let firstUserContent = ""
  if (firstUserMsg) {
    if (typeof firstUserMsg.content === "string") {
      // Take first 500 chars to keep hash fast while still being unique
      firstUserContent = firstUserMsg.content.slice(0, 500)
    } else if (Array.isArray(firstUserMsg.content)) {
      // For structured content, extract text blocks
      for (const block of firstUserMsg.content as Array<Record<string, unknown>>) {
        if (block.type === "text" && typeof block.text === "string") {
          firstUserContent = (block.text as string).slice(0, 500)
          break
        }
      }
    }
  }

  // Combine system prompt (first 500 chars) + first user message
  const systemSlice = (systemPrompt ?? "").slice(0, 500)
  const material = `${systemSlice}|||${firstUserContent}`

  if (!material || material === "|||") {
    // Fallback: if no content to hash, use random UUID
    consola.debug("[conversation-context] No content to hash, using random UUID")
    return randomUUID()
  }

  // SHA-256 → take first 16 bytes → format as UUID v4
  const hash = createHash("sha256").update(material).digest("hex")
  const uuid = [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `4${hash.slice(13, 16)}`, // version 4
    `${(8 + (Number.parseInt(hash[16], 16) % 4)).toString(16)}${hash.slice(17, 20)}`, // variant 1
    hash.slice(20, 32),
  ].join("-")

  consola.debug(`[conversation-context] Derived interaction ID: ${uuid}`)
  return uuid
}

/**
 * Extract system prompt string from Anthropic payload format.
 * System can be a string or an array of text blocks.
 */
export function extractSystemPrompt(
  system: string | Array<{ type: string; text: string }> | undefined,
): string | undefined {
  if (!system) return undefined
  if (typeof system === "string") return system
  if (Array.isArray(system)) {
    return system
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n")
  }
  return undefined
}

/**
 * Extract system prompt string from OpenAI payload format.
 * System messages are messages with role "system" or "developer".
 */
export function extractOpenAISystemPrompt(
  messages: Array<{ role: string; content: unknown }>,
): string | undefined {
  const systemMsgs = messages.filter(
    (m) => m.role === "system" || m.role === "developer",
  )
  if (systemMsgs.length === 0) return undefined

  return systemMsgs
    .map((m) => {
      if (typeof m.content === "string") return m.content
      if (Array.isArray(m.content)) {
        return (m.content as Array<Record<string, unknown>>)
          .filter((b) => b.type === "text")
          .map((b) => b.text as string)
          .join("\n")
      }
      return ""
    })
    .join("\n")
}

/**
 * Detect if a request is a follow-up (tool use round-trip) vs initial user request.
 *
 * From the MITM dump:
 * - First request in a conversation: x-initiator = "user"
 * - Follow-up requests (after tool use): x-initiator = "agent"
 *
 * Detection: if the LAST user message contains tool_result blocks,
 * this is a follow-up after a tool use.
 */
export function isFollowUpRequest(
  messages: Array<{ role: string; content: unknown }>,
): boolean {
  if (messages.length === 0) return false

  // Find the last user message
  const lastUserMsg = [...messages].reverse().find((m) => m.role === "user")
  if (!lastUserMsg) return false

  // Check if the last user message contains tool_result blocks
  if (Array.isArray(lastUserMsg.content)) {
    return (lastUserMsg.content as Array<Record<string, unknown>>).some(
      (block) => block.type === "tool_result",
    )
  }

  return false
}
