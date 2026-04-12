import { Hono } from "hono"

import { forwardError } from "~/lib/error"
import { state } from "~/lib/state"
import { cacheModels } from "~/lib/utils"

export const modelRoutes = new Hono()

modelRoutes.get("/", async (c) => {
  try {
    if (!state.models) {
      // This should be handled by startup logic, but as a fallback.
      await cacheModels()
    }

    const models = state.models?.data.map((model) => ({
      id: model.id,
      object: "model",
      type: "model",
      created: 0, // No date available from source
      created_at: new Date(0).toISOString(), // No date available from source
      owned_by: model.vendor,
      display_name: model.name,
      // Expose context window limits for Claude Code context management
      // Note: some models (embeddings, gpt-41-copilot, etc.) have no `limits` in capabilities
      ...(model.capabilities?.limits?.max_context_window_tokens !== undefined && {
        context_window: model.capabilities.limits.max_context_window_tokens,
      }),
      ...(model.capabilities?.limits?.max_output_tokens !== undefined && {
        max_output_tokens: model.capabilities.limits.max_output_tokens,
      }),
    }))

    return c.json({
      object: "list",
      data: models,
      has_more: false,
    })
  } catch (error) {
    return await forwardError(c, error)
  }
})
