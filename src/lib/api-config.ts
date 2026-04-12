import { randomUUID } from "node:crypto"

import type { State } from "./state"

export const standardHeaders = () => ({
  "content-type": "application/json",
  accept: "application/json",
})

const COPILOT_VERSION_FALLBACK = "0.41.2"
const userAgent = (state: State) =>
  `GitHubCopilotChat/${state.copilotChatVersion ?? COPILOT_VERSION_FALLBACK}`

// API versions per host (verified from MITM dump)
const COPILOT_API_VERSION = "2025-05-01" // proxy.individual
const API_INDIVIDUAL_VERSION = "2025-10-01" // api.individual
const GITHUB_API_VERSION = "2025-04-01" // api.github.com /copilot_internal/*
const GITHUB_USER_API_VERSION = "2022-11-28" // api.github.com /user

/**
 * Browser-like headers that real Electron/VS Code sends on every request.
 * Bug 1.2: These were missing entirely.
 */
const browserHeaders = () => ({
  "sec-fetch-site": "none",
  "sec-fetch-mode": "no-cors",
  "sec-fetch-dest": "empty",
  "accept-encoding": "gzip, deflate, br, zstd",
  priority: "u=4, i",
})

/**
 * Base URL for the Copilot proxy, parsed from the token's proxy-ep claim.
 * Falls back to proxy.individual.githubcopilot.com (verified from MITM dump).
 */
export const copilotBaseUrl = (state: State) =>
  state.proxyBaseUrl
  ?? (state.accountType === "individual" ?
    "https://proxy.individual.githubcopilot.com"
  : `https://proxy.${state.accountType}.githubcopilot.com`)

/**
 * Base URL for api.individual, parsed from the token's api-ep claim.
 * Bug 1.9: Project was only parsing proxy-ep, missing api-ep entirely.
 */
export const apiIndividualBaseUrl = (state: State) =>
  state.apiBaseUrl
  ?? (state.accountType === "individual" ?
    "https://api.individual.githubcopilot.com"
  : `https://api.${state.accountType}.githubcopilot.com`)

/**
 * Headers for /chat/completions requests (to api.individual).
 * Header audit: Dump confirms chat/completions goes to api.individual with
 * API version 2025-10-01 and the full apiIndividual header set.
 * Bug 1.1 fix: Added copilot-integration-id, editor-device-id, editor-plugin-version,
 * editor-version, vscode-machineid, vscode-sessionid (all 100% in dump).
 */
export const chatCompletionHeaders = (
  state: State,
  vision: boolean = false,
) => {
  const version = state.copilotChatVersion ?? COPILOT_VERSION_FALLBACK

  const headers: Record<string, string> = {
    authorization: `Bearer ${state.copilotToken}`,
    "content-type": "application/json",
    "copilot-integration-id": "vscode-chat",
    "editor-device-id": state.telemetry?.devDeviceId ?? "",
    "editor-plugin-version": `copilot-chat/${version}`,
    "editor-version": `vscode/${state.vsCodeVersion}`,
    "user-agent": `GitHubCopilotChat/${version}`,
    "x-github-api-version": API_INDIVIDUAL_VERSION,
    "x-request-id": randomUUID(),
    "x-vscode-user-agent-library-version": "electron-fetch",
    ...browserHeaders(),
    ...(state.sessionId && { "vscode-sessionid": state.sessionId }),
    ...(state.machineId && { "vscode-machineid": state.machineId }),
    ...(state.telemetry?.experimentContext && {
      "vscode-abexpcontext": state.telemetry.experimentContext,
    }),
  }

  if (vision) headers["copilot-vision-request"] = "true"

  return headers
}

/**
 * Headers for inline completions (to proxy.individual).
 * Bug 1.1/1.3: Inline has different headers from chat, including additional fields.
 */
export const inlineCompletionHeaders = (state: State) => {
  const version = state.copilotChatVersion ?? COPILOT_VERSION_FALLBACK

  return {
    authorization: `Bearer ${state.copilotToken}`,
    "content-type": "application/json",
    "copilot-language-server-version": version,
    "editor-plugin-version": `copilot-chat/${version}`,
    "editor-version": `vscode/${state.vsCodeVersion}`,
    "openai-intent": "copilot-ghost",
    "openai-organization": "github-copilot",
    "user-agent": `GitHubCopilotChat/${version}`,
    "x-copilot-async": "true",
    "x-copilot-speculative": "false",
    "x-github-api-version": COPILOT_API_VERSION,
    "x-request-id": randomUUID(),
    "x-vscode-user-agent-library-version": "electron-fetch",
    ...browserHeaders(),
    ...(state.sessionId && { "vscode-sessionid": state.sessionId }),
    ...(state.machineId && { "vscode-machineid": state.machineId }),
  } as Record<string, string>
}

/**
 * Headers for api.individual metadata requests (/models, /agents, etc.).
 * Bug 1.8: api.individual uses version 2025-10-01, not 2025-05-01.
 * Note: openai-intent is NOT sent by default — only /models GET sends model-access.
 */
export const apiIndividualHeaders = (state: State) => {
  const version = state.copilotChatVersion ?? COPILOT_VERSION_FALLBACK

  return {
    authorization: `Bearer ${state.copilotToken}`,
    "copilot-integration-id": "vscode-chat",
    "editor-device-id": state.telemetry?.devDeviceId ?? "",
    "editor-plugin-version": `copilot-chat/${version}`,
    "editor-version": `vscode/${state.vsCodeVersion}`,
    "user-agent": `GitHubCopilotChat/${version}`,
    "x-github-api-version": API_INDIVIDUAL_VERSION,
    "x-request-id": randomUUID(),
    "x-vscode-user-agent-library-version": "electron-fetch",
    ...browserHeaders(),
    ...(state.sessionId && { "vscode-sessionid": state.sessionId }),
    ...(state.machineId && { "vscode-machineid": state.machineId }),
    ...(state.telemetry?.experimentContext && {
      "vscode-abexpcontext": state.telemetry.experimentContext,
    }),
  } as Record<string, string>
}

/**
 * Headers for /v1/messages requests (Anthropic native endpoint on api.individual).
 * Verified from MITM dump Flow #195: identical to chatCompletionHeaders but includes
 * anthropic-beta header when present in the incoming request.
 */
export const anthropicMessagesHeaders = (
  state: State,
  options?: { anthropicBeta?: string; vision?: boolean },
) => {
  const version = state.copilotChatVersion ?? COPILOT_VERSION_FALLBACK

  const headers: Record<string, string> = {
    authorization: `Bearer ${state.copilotToken}`,
    "content-type": "application/json",
    "copilot-integration-id": "vscode-chat",
    "editor-device-id": state.telemetry?.devDeviceId ?? "",
    "editor-plugin-version": `copilot-chat/${version}`,
    "editor-version": `vscode/${state.vsCodeVersion}`,
    "user-agent": `GitHubCopilotChat/${version}`,
    "x-github-api-version": API_INDIVIDUAL_VERSION,
    "x-request-id": randomUUID(),
    "x-vscode-user-agent-library-version": "electron-fetch",
    ...browserHeaders(),
    ...(state.sessionId && { "vscode-sessionid": state.sessionId }),
    ...(state.machineId && { "vscode-machineid": state.machineId }),
    ...(state.telemetry?.experimentContext && {
      "vscode-abexpcontext": state.telemetry.experimentContext,
    }),
  }

  if (options?.anthropicBeta) {
    headers["anthropic-beta"] = options.anthropicBeta
  }
  if (options?.vision) {
    headers["copilot-vision-request"] = "true"
  }

  return headers
}

/** @deprecated Use chatCompletionHeaders or inlineCompletionHeaders instead */
export const copilotHeaders = chatCompletionHeaders

export const GITHUB_API_BASE_URL = "https://api.github.com"

/**
 * Headers for GitHub REST API (/copilot_internal/v2/token, etc.).
 * Bug 1.5: Removed extra content-type/accept, added vscode-abexpcontext.
 */
export const githubHeaders = (state: State) => ({
  authorization: `token ${state.githubToken}`,
  "user-agent": userAgent(state),
  "x-github-api-version": GITHUB_API_VERSION,
  "x-vscode-user-agent-library-version": "electron-fetch",
  ...browserHeaders(),
  ...(state.telemetry?.experimentContext && {
    "vscode-abexpcontext": state.telemetry.experimentContext,
  }),
})

/**
 * Headers for GitHub REST API /user endpoint.
 * Dump audit: /user uses different headers from /copilot_internal/*:
 *   - accept: application/vnd.github+json (not application/json)
 *   - authorization: Bearer (not 'token')
 *   - x-github-api-version: 2022-11-28 (not 2025-04-01)
 *   - No content-type on GET requests
 */
export const userProfileHeaders = (state: State) => ({
  accept: "application/vnd.github+json",
  authorization: `Bearer ${state.githubToken}`,
  "user-agent": userAgent(state),
  "x-github-api-version": GITHUB_USER_API_VERSION,
  "x-vscode-user-agent-library-version": "electron-fetch",
  ...browserHeaders(),
})

export const GITHUB_BASE_URL = "https://github.com"
export const GITHUB_CLIENT_ID = "Iv1.b507a08c87ecfe98"
export const GITHUB_APP_SCOPES = ["read:user"].join(" ")
