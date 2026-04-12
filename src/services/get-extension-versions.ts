const EXTENSIONS_TO_FETCH = [
  "ms-python.python",
  "ms-python.vscode-pylance",
  "ms-vscode.cmake-tools",
  "ms-vscode.cpptools",
  "ms-vscode.vscode-typescript-next",
  "GitHub.copilot",
]

export const EXTENSION_VERSION_FALLBACKS: Record<string, string> = {
  "ms-python.python": "2026.4.0",
  "ms-python.vscode-pylance": "2026.1.1",
  "ms-vscode.cmake-tools": "1.22.28",
  "ms-vscode.cpptools": "1.31.3",
  "ms-vscode.vscode-typescript-next": "6.0.20260324",
  "GitHub.copilot": "1.378.1799",
}

export async function getExtensionVersions(): Promise<Record<string, string>> {
  const controller = new AbortController()
  const timeout = setTimeout(() => {
    controller.abort()
  }, 8000)

  try {
    const response = await fetch(
      "https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          filters: EXTENSIONS_TO_FETCH.map((ext) => ({
            criteria: [{ filterType: 7, value: ext }],
          })),
          flags: 0x200,
        }),
        signal: controller.signal,
      },
    )

    const data = (await response.json()) as {
      results: Array<{
        extensions: Array<{
          extensionName: string
          publisher: { publisherName: string }
          versions: Array<{ version: string }>
        }>
      }>
    }

    const result = { ...EXTENSION_VERSION_FALLBACKS }

    for (const filterResult of data.results) {
      for (const ext of filterResult.extensions) {
        const fullId = `${ext.publisher.publisherName}.${ext.extensionName}`
        const version = ext.versions[0]?.version

        if (version) {
          result[fullId] = version
        }
      }
    }

    return result
  } catch {
    return { ...EXTENSION_VERSION_FALLBACKS }
  } finally {
    clearTimeout(timeout)
  }
}
