const FALLBACK = "0.41.2"

export async function getCopilotChatVersion() {
  const controller = new AbortController()
  const timeout = setTimeout(() => {
    controller.abort()
  }, 5000)

  try {
    const response = await fetch(
      "https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          filters: [
            {
              criteria: [{ filterType: 7, value: "GitHub.copilot-chat" }],
            },
          ],
          flags: 0x200,
        }),
        signal: controller.signal,
      },
    )

    const data = (await response.json()) as {
      results: Array<{
        extensions: Array<{
          versions: Array<{ version: string }>
        }>
      }>
    }
    const version = data.results[0].extensions[0].versions[0].version

    if (version) {
      return version
    }

    return FALLBACK
  } catch {
    return FALLBACK
  } finally {
    clearTimeout(timeout)
  }
}
