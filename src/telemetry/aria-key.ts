import consola from "consola"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { ONEDS_INGESTION_KEY_FALLBACK } from "./constants"

/**
 * Resolve the 1DS ingestion key for OneCollector authentication.
 *
 * Scans locally installed VS Code extensions to find the Copilot Chat
 * extension's ariaKey from package.json. Falls back to hardcoded key
 * if detection fails.
 *
 * The ariaKey format: `{guid}-{guid}-{number}`
 *   - First segment (before first `-`): used as iKey with `o:` prefix in payload
 *   - Full string: used as `apikey` HTTP header for OneCollector auth
 */
export async function resolveOneDSIngestionKey(): Promise<string> {
  try {
    const key = await scanForAriaKey()
    if (key) {
      consola.debug(
        `1DS ingestion key resolved from local extension: ${key.slice(0, 12)}...`,
      )
      return key
    }
  } catch {
    // Non-fatal — fall through to fallback
  }

  consola.debug("1DS ingestion key: using fallback")
  return ONEDS_INGESTION_KEY_FALLBACK
}

/**
 * Scan VS Code extension directories for the Copilot Chat ariaKey.
 * Checks both stable and insiders installations.
 */
async function scanForAriaKey(): Promise<string | undefined> {
  const home = os.homedir()

  const extDirs =
    process.platform === "win32" ?
      [
        path.join(home, ".vscode", "extensions"),
        path.join(home, ".vscode-insiders", "extensions"),
      ]
    : [
        path.join(home, ".vscode", "extensions"),
        path.join(home, ".vscode-insiders", "extensions"),
        path.join(home, ".vscode-server", "extensions"),
      ]

  for (const extDir of extDirs) {
    const key = await findAriaKeyInDir(extDir)
    if (key) return key
  }

  return undefined
}

async function findAriaKeyInDir(extDir: string): Promise<string | undefined> {
  let entries: Array<string>
  try {
    entries = await fs.readdir(extDir)
  } catch {
    return undefined
  }

  // Find github.copilot-chat-* directories, sort descending to get newest first
  const copilotDirs = entries
    .filter((e) => e.startsWith("github.copilot-chat-"))
    .sort()
    .reverse()

  for (const dir of copilotDirs) {
    try {
      const pkgPath = path.join(extDir, dir, "package.json")
      const raw = await fs.readFile(pkgPath)
      const pkg = JSON.parse(raw.toString()) as { ariaKey?: string }

      if (pkg.ariaKey && pkg.ariaKey.length > 32) {
        return pkg.ariaKey
      }
    } catch {
      // Skip this directory
    }
  }

  return undefined
}
