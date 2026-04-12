const VSCODE_UPDATE_URL =
  "https://update.code.visualstudio.com/api/update/win32-x64-user/stable/latest"

const FALLBACK = {
  commitHash: "e54c774e0add60467559eb0d1e229c3286413e07",
  releaseDate: "2026-03-24T15:07:18+01:00",
  electronVersion: "39.8.3",
  chromiumVersion: "142.0.7444.265",
}

export interface VSCodeMetadata {
  commitHash: string
  releaseDate: string
  electronVersion: string
  chromiumVersion: string
}

export async function fetchVSCodeMetadata(): Promise<VSCodeMetadata> {
  try {
    // Step 1: Fetch VS Code update API + electron-to-chromium mapping in parallel
    const [updateData, chromiumMapping] = await Promise.all([
      fetchVSCodeUpdateAPI(),
      fetchElectronToChromiumMapping(),
    ])

    // Step 2: Fetch Electron version from VS Code's package.json using commit hash
    const electronVersion = await fetchElectronVersion(updateData.commitHash)

    // Step 3: Look up Chromium version from mapping
    const chromiumVersion =
      chromiumMapping[electronVersion] ?? FALLBACK.chromiumVersion

    return {
      commitHash: updateData.commitHash,
      releaseDate: updateData.releaseDate,
      electronVersion,
      chromiumVersion,
    }
  } catch {
    return FALLBACK
  }
}

async function fetchVSCodeUpdateAPI(): Promise<{
  commitHash: string
  releaseDate: string
}> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5000)

  try {
    const response = await fetch(VSCODE_UPDATE_URL, {
      signal: controller.signal,
    })

    if (!response.ok)
      return {
        commitHash: FALLBACK.commitHash,
        releaseDate: FALLBACK.releaseDate,
      }

    const data = (await response.json()) as {
      productVersion?: string
      version?: string // This is the commit hash
      timestamp?: number
    }

    return {
      commitHash: data.version ?? FALLBACK.commitHash,
      releaseDate:
        data.timestamp ?
          new Date(data.timestamp).toISOString()
        : FALLBACK.releaseDate,
    }
  } catch {
    return {
      commitHash: FALLBACK.commitHash,
      releaseDate: FALLBACK.releaseDate,
    }
  } finally {
    clearTimeout(timeout)
  }
}

async function fetchElectronVersion(commitHash: string): Promise<string> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5000)

  try {
    const response = await fetch(
      `https://raw.githubusercontent.com/microsoft/vscode/${commitHash}/package.json`,
      { signal: controller.signal },
    )

    if (!response.ok) return FALLBACK.electronVersion

    const pkg = (await response.json()) as {
      devDependencies?: { electron?: string }
    }

    return pkg.devDependencies?.electron ?? FALLBACK.electronVersion
  } catch {
    return FALLBACK.electronVersion
  } finally {
    clearTimeout(timeout)
  }
}

async function fetchElectronToChromiumMapping(): Promise<
  Record<string, string>
> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10000)

  try {
    const response = await fetch(
      "https://cdn.jsdelivr.net/npm/electron-to-chromium@latest/full-versions.json",
      { signal: controller.signal },
    )

    if (!response.ok) return {}

    return (await response.json()) as Record<string, string>
  } catch {
    return {}
  } finally {
    clearTimeout(timeout)
  }
}
