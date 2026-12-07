import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { LINUX_DESKTOP_FILENAME, LINUX_DESKTOP_ID } from '../../shared/applicationIdentity.ts'

export interface WslDesktopIntegrationOptions {
  workspaceRoot: string
  dataHome: string
  npmExecutable: string
  iconSources: readonly { size: number; source: string }[]
  desktopEntrySource: string
  updateIconCache?: (iconThemeDirectory: string) => boolean
}

function refreshIconCache(iconThemeDirectory: string): boolean {
  try {
    execFileSync('gtk-update-icon-cache', ['--force', '--ignore-theme-index', iconThemeDirectory], { stdio: 'pipe' })
    return true
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
      return false
    }
    throw error
  }
}

function quoteDesktopArgument(value: string) {
  return `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`
}

function quoteShellArgument(value: string) {
  return `'${value.replaceAll("'", "'\\''")}'`
}

export async function installWslDesktopIntegration({
  workspaceRoot,
  dataHome,
  npmExecutable,
  iconSources,
  desktopEntrySource,
  updateIconCache = refreshIconCache
}: WslDesktopIntegrationOptions) {
  const applications = path.join(dataHome, 'applications')
  const iconThemeDirectory = path.join(dataHome, 'icons', 'hicolor')
  const launcherDir = path.join(dataHome, 'tessera')
  const desktopEntryPath = path.join(applications, LINUX_DESKTOP_FILENAME)
  const launcherPath = path.join(launcherDir, 'tessera-dev')

  await Promise.all([
    fs.mkdir(applications, { recursive: true }),
    fs.mkdir(iconThemeDirectory, { recursive: true }),
    fs.mkdir(launcherDir, { recursive: true })
  ])
  await fs.rm(path.join(applications, 'tessera.desktop'), { force: true })
  const iconPaths = await Promise.all(
    iconSources.map(async ({ size, source }) => {
      const appsDirectory = path.join(iconThemeDirectory, `${size}x${size}`, 'apps')
      await fs.mkdir(appsDirectory, { recursive: true })
      const iconPath = path.join(appsDirectory, 'tessera.png')
      await fs.copyFile(source, iconPath)
      return iconPath
    })
  )

  await fs.writeFile(
    launcherPath,
    `#!/bin/sh\nset -eu\ncd ${quoteShellArgument(workspaceRoot)}\nexec ${quoteShellArgument(npmExecutable)} run dev\n`,
    { mode: 0o755 }
  )
  await fs.chmod(launcherPath, 0o755)

  const entry = (await fs.readFile(desktopEntrySource, 'utf8'))
    .replace(/^Exec=.*$/m, `Exec=${quoteDesktopArgument(launcherPath)}`)
    .replace(/^TryExec=.*$/m, `TryExec=${quoteDesktopArgument(launcherPath)}`)
    .replace(/^StartupWMClass=.*$/m, `StartupWMClass=${LINUX_DESKTOP_ID}`)
  await fs.writeFile(desktopEntryPath, entry)
  const iconCacheUpdated = updateIconCache(iconThemeDirectory)

  return { desktopEntryPath, iconPaths, launcherPath, iconCacheUpdated }
}
