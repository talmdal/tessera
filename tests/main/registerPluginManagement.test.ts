import { describe, expect, it, vi } from 'vitest'
import { PluginManager } from '../../core/plugins/PluginManager'
import { createPluginContext, createPluginRuntime } from '../../core/plugins/PluginContext'
import {
  PLUGINS_APPLY_SELECTION,
  PLUGINS_DEACTIVATION_PLAN,
  PLUGINS_LIST,
  PLUGINS_SET_ENABLED
} from '../../shared/plugins/management'
import { registerPluginManagement } from '../../shell/main/plugins/registerPluginManagement'
import { createLogger, MemoryPluginSource, manifest } from '../helpers/runtime'

function setup(competingStorageProvider = false) {
  const runtime = createPluginRuntime()
  const shell = createPluginContext('shell', runtime).context
  const source = new MemoryPluginSource([
    {
      location: '/plugins/storage',
      manifest: manifest('storage', { services: { provides: ['storage.engine'] } }),
      module: {
        activate: (context: ReturnType<typeof createPluginContext>['context']) => {
          context.services.provide('storage', 'storage.engine', {})
        }
      }
    },
    {
      location: '/plugins/book',
      manifest: manifest('book', { services: { requires: ['storage.engine'] } }),
      module: { activate: vi.fn() }
    },
    {
      location: '/plugins/dev-tools',
      manifest: manifest('dev-tools', { enabledByDefault: false }),
      module: { activate: vi.fn() }
    },
    ...(competingStorageProvider
      ? [
          {
            location: '/plugins/storage-alt',
            manifest: manifest('storage-alt', { services: { provides: ['storage.engine'] } }),
            module: { activate: vi.fn() }
          }
        ]
      : [])
  ])
  const plugins = new PluginManager(source, runtime, createLogger())
  const persistPluginSelection = vi.fn()
  const events: string[] = []
  runtime.events.subscribe(event => events.push(event.name))
  registerPluginManagement(shell, plugins, persistPluginSelection, createLogger())
  const dispatch = (channel: string, data?: unknown, windowId = 1) =>
    runtime.ipc.dispatch({ channel, data }, { windowId })
  return { plugins, persistPluginSelection, events, dispatch }
}

describe('plugin management IPC', () => {
  it('only serves a real window', async () => {
    const { dispatch } = setup()

    await expect(dispatch(PLUGINS_LIST, undefined, -1)).resolves.toMatchObject({
      ok: false,
      error: { message: 'Plugin management is available only to a window' }
    })
  })

  it('returns the deactivation chain, requires confirmation, then applies and persists the selection', async () => {
    const { plugins, persistPluginSelection, events, dispatch } = setup()
    await plugins.activateAll()

    await expect(dispatch(PLUGINS_DEACTIVATION_PLAN, { id: 'storage' })).resolves.toMatchObject({
      ok: true,
      data: ['book', 'storage']
    })

    await expect(
      dispatch(PLUGINS_SET_ENABLED, { id: 'storage', enabled: false, expectedDeactivations: [] })
    ).resolves.toMatchObject({
      ok: true,
      data: { status: 'confirmation-required', deactivations: ['book', 'storage'] }
    })
    expect(persistPluginSelection).not.toHaveBeenCalled()

    await expect(
      dispatch(PLUGINS_SET_ENABLED, {
        id: 'storage',
        enabled: false,
        expectedDeactivations: ['book', 'storage']
      })
    ).resolves.toMatchObject({ ok: true, data: { status: 'updated' } })

    expect(persistPluginSelection).toHaveBeenCalledWith(['storage'], [])
    expect(events).toContain('shell:plugins.changed')
    expect(plugins.managedPlugins.find(plugin => plugin.id === 'storage')).toMatchObject({
      enabled: false,
      active: false
    })
    expect(plugins.managedPlugins.find(plugin => plugin.id === 'book')).toMatchObject({
      enabled: true,
      active: false
    })
  })

  it('persists an explicit opt-in for a plugin disabled by default', async () => {
    const { plugins, persistPluginSelection, dispatch } = setup()
    await plugins.activateAll()

    await expect(dispatch(PLUGINS_SET_ENABLED, { id: 'dev-tools', enabled: true })).resolves.toMatchObject({
      ok: true,
      data: { status: 'updated' }
    })

    expect(persistPluginSelection).toHaveBeenCalledWith([], ['dev-tools'])
    expect(plugins.managedPlugins.find(plugin => plugin.id === 'dev-tools')).toMatchObject({
      enabledByDefault: false,
      enabled: true,
      active: true
    })
  })

  it('confirms dependent deactivation before applying a complete selection', async () => {
    const { plugins, persistPluginSelection, dispatch } = setup()
    await plugins.activateAll()

    await expect(dispatch(PLUGINS_APPLY_SELECTION, { enabled: ['book', 'dev-tools'] })).resolves.toMatchObject({
      ok: true,
      data: { status: 'confirmation-required', deactivations: ['book', 'storage'] }
    })
    expect(persistPluginSelection).not.toHaveBeenCalled()
    expect(plugins.managedPlugins.find(plugin => plugin.id === 'storage')?.active).toBe(true)

    await expect(
      dispatch(PLUGINS_APPLY_SELECTION, {
        enabled: ['book', 'dev-tools'],
        expectedDeactivations: ['book', 'storage']
      })
    ).resolves.toMatchObject({ ok: true, data: { status: 'updated' } })

    expect(persistPluginSelection).toHaveBeenCalledWith(['storage'], ['dev-tools'])
    expect(plugins.managedPlugins.find(plugin => plugin.id === 'storage')).toMatchObject({
      enabled: false,
      active: false
    })
    expect(plugins.managedPlugins.find(plugin => plugin.id === 'book')).toMatchObject({
      enabled: true,
      active: false
    })
  })

  it('rejects unknown plugin ids in a complete selection', async () => {
    const { dispatch } = setup()

    await expect(dispatch(PLUGINS_APPLY_SELECTION, { enabled: ['missing'] })).resolves.toMatchObject({
      ok: false,
      error: { message: 'Plugin "missing" is not installed' }
    })
  })

  it('rejects a selection that switches or enables a competing active service provider', async () => {
    const { plugins, persistPluginSelection, dispatch } = setup(true)
    await plugins.activateAll()
    const enabled = plugins.managedPlugins.filter(plugin => plugin.enabled).map(plugin => plugin.id)

    await expect(dispatch(PLUGINS_APPLY_SELECTION, { enabled: [...enabled, 'storage-alt'] })).resolves.toMatchObject({
      ok: false,
      error: {
        message: 'Cannot enable "storage-alt" while "storage" provides service "storage.engine"'
      }
    })
    await expect(
      dispatch(PLUGINS_APPLY_SELECTION, { enabled: enabled.filter(id => id !== 'storage') })
    ).resolves.toMatchObject({
      ok: false,
      error: { message: 'Cannot change the active provider of service "storage.engine" from Plugin Options' }
    })
    expect(persistPluginSelection).not.toHaveBeenCalled()
    expect(plugins.managedPlugins.find(plugin => plugin.id === 'storage')).toMatchObject({
      enabled: true,
      active: true
    })
  })
})
