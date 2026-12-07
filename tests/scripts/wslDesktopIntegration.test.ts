import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { installWslDesktopIntegration } from '../../scripts/wsl/desktopIntegration'

const temporaryDirectories: string[] = []

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map(directory => fs.rm(directory, { recursive: true, force: true })))
})

describe('WSL desktop integration', () => {
  it('installs an icon and matching desktop launcher in the user data directory', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tessera wsl setup '))
    temporaryDirectories.push(root)
    const workspaceRoot = path.join(root, 'workspace with spaces')
    const dataHome = path.join(root, 'user data')
    const iconSource = path.join(root, 'icons')
    const desktopEntrySource = path.join(root, 'template.desktop')
    await fs.mkdir(workspaceRoot)
    await fs.mkdir(iconSource)
    await fs.mkdir(path.join(dataHome, 'applications'), { recursive: true })
    await fs.writeFile(path.join(dataHome, 'applications', 'tessera.desktop'), 'old desktop entry')
    await fs.writeFile(path.join(iconSource, '16x16.png'), 'small-icon')
    await fs.writeFile(path.join(iconSource, '256x256.png'), 'large-icon')
    await fs.writeFile(
      desktopEntrySource,
      '[Desktop Entry]\nName=Tessera\nExec=tessera %U\nTryExec=tessera\nIcon=tessera\nStartupWMClass=old\n'
    )

    const result = await installWslDesktopIntegration({
      workspaceRoot,
      dataHome,
      npmExecutable: '/usr/bin/npm',
      iconSources: [
        { size: 16, source: path.join(iconSource, '16x16.png') },
        { size: 256, source: path.join(iconSource, '256x256.png') }
      ],
      desktopEntrySource,
      updateIconCache: directory => {
        expect(directory).toBe(path.join(dataHome, 'icons', 'hicolor'))
        return true
      }
    })

    expect(await fs.readFile(result.iconPaths[0], 'utf8')).toBe('small-icon')
    expect(await fs.readFile(result.iconPaths[1], 'utf8')).toBe('large-icon')
    const entry = await fs.readFile(result.desktopEntryPath, 'utf8')
    expect(path.basename(result.desktopEntryPath)).toBe('io.github.talmdal.tessera.desktop')
    expect(entry).toContain(`Exec="${result.launcherPath}"`)
    expect(entry).toContain(`TryExec="${result.launcherPath}"`)
    expect(entry).toContain('Icon=tessera')
    expect(entry).toContain('StartupWMClass=io.github.talmdal.tessera')
    expect(await fs.readFile(result.launcherPath, 'utf8')).toContain(`cd '${workspaceRoot}'`)
    expect((await fs.stat(result.launcherPath)).mode & 0o111).not.toBe(0)
    expect(result.iconCacheUpdated).toBe(true)
    await expect(fs.access(path.join(dataHome, 'applications', 'tessera.desktop'))).rejects.toThrow()
  })
})
