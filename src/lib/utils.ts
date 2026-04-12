import consola from "consola"

import { getModels } from "~/services/copilot/get-models"
import { getCopilotChatVersion } from "~/services/get-copilot-chat-version"
import { getExtensionVersions } from "~/services/get-extension-versions"
import { getVSCodeVersion } from "~/services/get-vscode-version"

import { state } from "./state"

export const sleep = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

export const isNullish = (value: unknown): value is null | undefined =>
  value === null || value === undefined

export async function cacheModels(): Promise<void> {
  const models = await getModels()
  state.models = models
}

const REFRESH_INTERVAL = 24 * 60 * 60 * 1000 // 24h

export const cacheVSCodeVersion = async () => {
  const response = await getVSCodeVersion()
  state.vsCodeVersion = response

  consola.info(`Using VSCode version: ${response}`)
}

export const cacheCopilotChatVersion = async () => {
  const response = await getCopilotChatVersion()
  state.copilotChatVersion = response

  consola.info(`Using Copilot Chat version: ${response}`)
}

export const startVersionRefreshInterval = () => {
  setInterval(async () => {
    await cacheVSCodeVersion()
    await cacheCopilotChatVersion()
    await cacheExtensionVersions()
  }, REFRESH_INTERVAL)
}

export const cacheExtensionVersions = async () => {
  const versions = await getExtensionVersions()

  if (state.telemetry) {
    state.telemetry.experimentExtVersions = versions
  }

  consola.info(`Refreshed ${Object.keys(versions).length} extension versions`)
}
