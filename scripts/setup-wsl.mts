import { accessSync, constants } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { installWslDesktopIntegration } from './wsl/desktopIntegration.ts'

function findExecutable(name: string) {
  for (const directory of (process.env.PATH ?? '').split(path.delimiter)) {
    const candidate = path.join(directory, name)
    try {
      accessSync(candidate, constants.X_OK)
      return candidate
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error.code === 'ENOENT' || error.code === 'EACCES')
      ) {
        continue
      }
      throw error
    }
  }
  throw new Error(`Could not find "${name}" on PATH`)
}

async function main() {
  if (process.platform !== 'linux' || (!process.env.WSL_DISTRO_NAME && !process.env.WSL_INTEROP)) {
    throw new Error('This setup is for WSL. Run it from a Linux WSL distribution.')
  }

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const dataHome = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share')
  const iconSizes = [16, 20, 24, 32, 48, 64, 128, 256, 512]
  const installed = await installWslDesktopIntegration({
    workspaceRoot: root,
    dataHome,
    npmExecutable: findExecutable('npm'),
    iconSources: iconSizes.map(size => ({
      size,
      source: path.join(root, 'dist', 'branding', 'linux', `${size}x${size}.png`)
    })),
    desktopEntrySource: path.join(root, 'assets', 'branding', 'tessera.desktop')
  })

  console.log(`Installed Tessera WSL desktop entry: ${installed.desktopEntryPath}`)
  console.log(`Installed ${installed.iconPaths.length} Tessera icon sizes`)
  if (!installed.iconCacheUpdated) {
    console.warn('gtk-update-icon-cache is unavailable; the desktop session may need to refresh its icon cache.')
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
