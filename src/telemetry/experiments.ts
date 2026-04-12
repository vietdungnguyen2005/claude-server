import consola from "consola"

import type { State } from "~/lib/state"

import { EXTENSION_VERSION_FALLBACKS } from "~/services/get-extension-versions"

const EXPERIMENTS_ENDPOINT = "https://default.exp-tas.com/vscode/ab"
const REFRESH_INTERVAL = 30 * 60 * 1000 // 30 min

export async function fetchExperimentContext(state: State): Promise<string> {
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 5000)

    // Bug 1.6: Real client sends ~25 headers, not just 3
    // Verified against dump: flow #6 (default.exp-tas.com GET, 13+ occurrences)
    const headers: Record<string, string> = {
      "user-agent": "node",
      "X-VSCode-Build": "Visual Studio Code",
      "X-VSCode-AppVersion": state.vsCodeVersion ?? "1.113.0",
      "X-MSEdge-ClientId": state.machineId ?? "",
      "X-VSCode-ExtensionName": "GitHub.copilot-chat",
      "X-VSCode-ExtensionVersion": state.copilotChatVersion ?? "0.41.2",
      "X-VSCode-Language": "en",
      "X-VSCode-TargetPopulation": "public",
      "X-GitHub-Copilot-SKU": state.sku ?? "",
      "X-VSCode-DevDeviceId": state.telemetry?.devDeviceId ?? "",
      "X-VSCode-Platform": getPlatformName(),
      "X-VSCode-ReleaseDate": state.telemetry?.vscodeReleaseDate ?? "",
      "X-Copilot-RelatedPluginVersion-githubcopilotchat":
        state.copilotChatVersion ?? "0.41.2",
      // Headers present in 11/11 node dump flows:
      "X-Microsoft-Internal-Org": "undefined",
      "X-GitHub-Copilot-ISSN": "0",
      "X-GitHub-Copilot-ISFCV1": "0",
      "X-GitHub-Copilot-IsVSCodeTeamMember": "0",
      "X-GitHub-Copilot-OrganizationList": "",
      // Related plugin versions — dynamically fetched from VS Marketplace API
      ...buildExtensionVersionHeaders(state),
      // Headers that appear after tracking_id is available (dump flow #70):
      ...(state.trackingId && {
        "X-Copilot-CopilotTrackingId": state.trackingId,
        "X-Copilot-ClientVersion": state.copilotChatVersion ?? "0.41.2",
        "X-Copilot-Engine": "gpt-41-copilot",
        "X-VSCode-ExtensionRelease": "stable",
      }),
    }

    const response = await fetch(EXPERIMENTS_ENDPOINT, {
      headers,
      signal: controller.signal,
    })
    clearTimeout(timeout)

    if (!response.ok) return ""

    // Parse JSON response and extract AssignmentContext field
    // Dump confirms response is JSON with: Features, Flights, Configs, AssignmentContext
    const json = (await response.json()) as { AssignmentContext?: string }
    return json.AssignmentContext ?? ""
  } catch {
    return ""
  }
}

function buildExtensionVersionHeaders(state: State): Record<string, string> {
  const ev = state.telemetry?.experimentExtVersions ?? {}
  const fb = EXTENSION_VERSION_FALLBACKS

  return {
    "X-Copilot-RelatedPluginVersion-githubcopilot": "undefined",
    "X-Copilot-RelatedPluginVersion-mspythonpython":
      ev["ms-python.python"] ?? fb["ms-python.python"],
    "X-Copilot-RelatedPluginVersion-mspythonvscodepylance":
      ev["ms-python.vscode-pylance"] ?? fb["ms-python.vscode-pylance"],
    "X-Copilot-RelatedPluginVersion-vscodetypescriptlanguagefeatures": "10.0.0",
    "X-Copilot-RelatedPluginVersion-msvscodecmaketools":
      ev["ms-vscode.cmake-tools"] ?? fb["ms-vscode.cmake-tools"],
    "X-Copilot-RelatedPluginVersion-msvscodecpptools":
      ev["ms-vscode.cpptools"] ?? fb["ms-vscode.cpptools"],
    "X-Copilot-RelatedPluginVersion-msvscodevscodetypescriptnext":
      ev["ms-vscode.vscode-typescript-next"]
      ?? fb["ms-vscode.vscode-typescript-next"],
    "X-VSCode-CompletionsInChatExtensionVersion":
      ev["GitHub.copilot"] ?? fb["GitHub.copilot"],
  }
}

function getPlatformName(): string {
  if (process.platform === "win32") return "Windows"
  if (process.platform === "darwin") return "macOS"
  return "Linux"
}

export function startExperimentRefresh(state: State): void {
  // Initial fetch
  void fetchExperimentContext(state).then((ctx) => {
    if (state.telemetry) {
      state.telemetry.experimentContext = ctx
      consola.debug("Experiment context fetched:", ctx.slice(0, 80))
    }
  })

  // Periodic refresh
  setInterval(() => {
    void fetchExperimentContext(state).then((ctx) => {
      if (state.telemetry) {
        state.telemetry.experimentContext = ctx
      }
    })
  }, REFRESH_INTERVAL)
}
