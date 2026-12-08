// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { BrowserWindow } from 'electron'
import { describe, expect, it, vi } from 'vitest'
import { PluginManager } from '../../core/plugins/PluginManager'
import { createPluginRuntime } from '../../core/plugins/PluginContext'
import { MENUS_EXTENSION_POINT } from '../../shared/menus/types'
import { activate } from '../../plugins/development-tools/src/privileged/index'
import { createLogger, MemoryPluginSource } from '../helpers/runtime'

const id = 'development-tools'
const location = path.resolve(__dirname, `../../plugins/${id}`)
const manifest = JSON.parse(readFileSync(path.join(location, 'manifest.json'), 'utf8'))

function setup() {
  const runtime = createPluginRuntime()
  const log = createLogger()
  const source = new MemoryPluginSource([{ location, manifest, module: { activate } }])
  const manager = new PluginManager(source, runtime, log)
  return { runtime, manager }
}

describe('development-tools plugin', () => {
  it('is disabled by default', async () => {
    const { runtime, manager } = setup()

    expect(await manager.activateAll()).toEqual([])
    expect(runtime.commands.has(`${id}.toggleDevTools`)).toBe(false)
    expect(runtime.extensions.getContributions(MENUS_EXTENSION_POINT)).toEqual([])
  })

  it('contributes the Tools menu item and toggles DevTools on the focused window', async () => {
    const toggleDevTools = vi.fn()
    vi.mocked(BrowserWindow.getFocusedWindow).mockReturnValue({
      webContents: { toggleDevTools }
    } as unknown as BrowserWindow)
    const { runtime, manager } = setup()

    await manager.activateAll()
    await manager.setEnabled(id, true)
    const active = await manager.activateAll()
    const item = runtime.extensions
      .getContributions(MENUS_EXTENSION_POINT)
      .map(contribution => contribution.impl as { command?: string; accelerator?: string })
      .find(contribution => contribution.command === `${id}.toggleDevTools`)

    expect(active.map(plugin => plugin.id)).toEqual([id])
    expect(item).toMatchObject({ command: `${id}.toggleDevTools`, accelerator: 'CmdOrCtrl+Shift+I' })

    await runtime.commands.execute(`${id}.toggleDevTools`)

    expect(toggleDevTools).toHaveBeenCalledOnce()
  })
})
