import { describe, it, expect, vi } from 'vitest'
import type { PluginContext } from '@tessera/types'
import { PluginManager } from '../../core/plugins/PluginManager'
import { ProblemLog, recordingLogger } from '../../core/problems/ProblemLog'
import { MemoryPluginSource, createLogger, createRuntime, manifest } from '../helpers/runtime'

const plugin = (id: string, module: unknown, extra: Record<string, unknown> = {}) => ({
  location: `/plugins/${id}`,
  manifest: manifest(id, extra),
  module
})

describe('PluginManager', () => {
  it('activates plugins with a scoped context', async () => {
    const runtime = createRuntime()
    const activate = vi.fn((context: PluginContext) => {
      context.commands.register('alpha.go', () => 'went')
    })
    const manager = new PluginManager(new MemoryPluginSource([plugin('alpha', { activate })]), runtime, createLogger())

    const active = await manager.activateAll()

    expect(active.map(m => m.id)).toEqual(['alpha'])
    expect(activate.mock.calls[0][0].pluginId).toBe('alpha')
    expect(runtime.commands.has('alpha.go')).toBe(true)
  })

  it('accepts a default-exported module object', async () => {
    const activate = vi.fn()
    const manager = new PluginManager(
      new MemoryPluginSource([plugin('alpha', { default: { activate } })]),
      createRuntime(),
      createLogger()
    )

    await manager.activateAll()

    expect(activate).toHaveBeenCalledOnce()
  })

  it('rejects a non-boolean enabledByDefault manifest field', async () => {
    const activate = vi.fn()
    const log = createLogger()
    const manager = new PluginManager(
      new MemoryPluginSource([plugin('alpha', { activate }, { enabledByDefault: 'true' })]),
      createRuntime(),
      log
    )

    await manager.activateAll()

    expect(activate).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('enabledByDefault must be a boolean'))
  })

  it('rejects a non-boolean nonDisableable manifest field', async () => {
    const activate = vi.fn()
    const log = createLogger()
    const manager = new PluginManager(
      new MemoryPluginSource([plugin('alpha', { activate }, { nonDisableable: 'true' })]),
      createRuntime(),
      log
    )

    await manager.activateAll()

    expect(activate).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('nonDisableable must be a boolean'))
  })

  it('isolates failures: bad manifests, missing activate and throwing plugins are skipped', async () => {
    const runtime = createRuntime()
    const log = createLogger()
    const source = new MemoryPluginSource([
      { location: '/plugins/bad', manifest: { id: 'Bad Id' }, module: {} },
      { location: '/plugins/shell', manifest: manifest('shell'), module: { activate: vi.fn() } },
      plugin('no-activate', {}),
      plugin('thrower', {
        activate: (context: PluginContext) => {
          context.commands.register('thrower.half', () => 1)
          throw new Error('nope')
        }
      }),
      plugin('good', { activate: vi.fn() })
    ])

    const active = await new PluginManager(source, runtime, log).activateAll()

    expect(active.map(m => m.id)).toEqual(['good'])
    expect(log.warn).toHaveBeenCalledTimes(2)
    expect(log.error).toHaveBeenCalledTimes(2)
    // Registrations from a failed activation are rolled back
    expect(runtime.commands.has('thrower.half')).toBe(false)
  })

  it('skips a second plugin with an id that is already active', async () => {
    const second = vi.fn()
    const source = new MemoryPluginSource([
      plugin('alpha', { activate: vi.fn() }),
      { ...plugin('alpha', { activate: second }), location: '/elsewhere/alpha' }
    ])

    await new PluginManager(source, createRuntime(), createLogger()).activateAll()

    expect(second).not.toHaveBeenCalled()
  })

  it('logs a duplicate service provider as informational instead of a problem', async () => {
    const inner = createLogger()
    const problems = new ProblemLog()
    const source = new MemoryPluginSource([
      plugin(
        'storage-sqlite',
        { activate: (context: PluginContext) => context.services.provide('storage-sqlite', 'storage.engine', {}) },
        { services: { provides: ['storage.engine'] } }
      ),
      plugin('storage-loki', { activate: vi.fn() }, { services: { provides: ['storage.engine'] } })
    ])

    await new PluginManager(source, createRuntime(), recordingLogger(inner, problems)).activateAll()

    expect(inner.info).toHaveBeenCalledWith(
      '[plugins] Skipping "storage-loki": service "storage.engine" is also provided by "storage-sqlite"'
    )
    expect(inner.warn).not.toHaveBeenCalledWith(expect.stringContaining('Skipping "storage-loki"'))
    expect(problems.list()).toEqual([])
  })

  it('blocks enabling a competing provider or disabling the current provider in Plugin Options', async () => {
    const runtime = createRuntime()
    const source = new MemoryPluginSource([
      plugin(
        'storage-sqlite',
        {
          activate: (context: PluginContext) => context.services.provide('storage-sqlite', 'storage.engine', {})
        },
        { services: { provides: ['storage.engine'] } }
      ),
      plugin('storage-loki', { activate: vi.fn() }, { services: { provides: ['storage.engine'] } })
    ])
    const manager = new PluginManager(source, runtime, createLogger(), { preferred: ['storage-sqlite'] })
    await manager.activateAll()

    expect(manager.managedPlugins).toMatchObject([
      { id: 'storage-sqlite', enabled: true, active: true, serviceLocks: ['storage.engine'] },
      {
        id: 'storage-loki',
        enabled: false,
        active: false,
        serviceConflicts: [
          { serviceId: 'storage.engine', providerId: 'storage-sqlite', providerName: 'storage-sqlite' }
        ]
      }
    ])
    expect(() => manager.validateEnabledSelection(['storage-sqlite', 'storage-loki'])).toThrow(
      'Cannot enable "storage-loki" while "storage-sqlite" provides service "storage.engine"'
    )
    expect(() => manager.validateEnabledSelection(['storage-loki'])).toThrow(
      'Cannot change the active provider of service "storage.engine" from Plugin Options'
    )
    expect(runtime.services.providerOf('storage.engine')).toBe('storage-sqlite')
  })

  it('deactivates in reverse order, calling deactivate and removing registrations', async () => {
    const runtime = createRuntime()
    const order: string[] = []
    const make = (id: string) => ({
      activate: (context: PluginContext) => {
        context.subscriptions.push(context.ipc.register(`${id}:ping`, () => id))
      },
      deactivate: () => {
        order.push(id)
      }
    })
    const manager = new PluginManager(
      new MemoryPluginSource([plugin('alpha', make('alpha')), plugin('beta', make('beta'))]),
      runtime,
      createLogger()
    )

    await manager.activateAll()
    await manager.deactivateAll()

    expect(order).toEqual(['beta', 'alpha'])
    expect(runtime.ipc.has('alpha:ping')).toBe(false)
    expect(manager.activePlugins).toEqual([])
  })

  it('restarts enabled dependents when a replacement provider becomes available', async () => {
    const runtime = createRuntime()
    const activationOrder: string[] = []
    const source = new MemoryPluginSource([
      {
        ...plugin(
          'storage-a',
          {
            activate: (context: PluginContext) => {
              activationOrder.push('storage-a')
              context.services.provide('storage-a', 'storage.engine', {})
            }
          },
          { services: { provides: ['storage.engine'] } }
        ),
        origin: 'bundled'
      },
      {
        ...plugin(
          'storage-b',
          {
            activate: (context: PluginContext) => {
              activationOrder.push('storage-b')
              context.services.provide('storage-b', 'storage.engine', {})
            }
          },
          { services: { provides: ['storage.engine'] } }
        ),
        origin: 'bundled'
      },
      {
        ...plugin(
          'app-state',
          {
            activate: (context: PluginContext) => {
              activationOrder.push('app-state')
              context.services.provide('app-state', 'app.state', {})
            }
          },
          { services: { requires: ['storage.engine'], provides: ['app.state'] }, nonDisableable: true }
        ),
        origin: 'bundled'
      },
      plugin('book', { activate: () => activationOrder.push('book') }, { services: { requires: ['app.state'] } })
    ])
    const manager = new PluginManager(source, runtime, createLogger(), { preferred: ['storage-a'] })

    await manager.activateAll()
    expect(manager.deactivationPlan('storage-a')).toEqual(['book', 'app-state', 'storage-a'])

    await manager.setEnabled('storage-a', false)

    expect(runtime.services.providerOf('storage.engine')).toBe('storage-b')
    expect(manager.managedPlugins.find(p => p.id === 'app-state')).toMatchObject({ enabled: true, active: true })
    expect(manager.managedPlugins.find(p => p.id === 'book')).toMatchObject({ enabled: true, active: true })
    expect(manager.disabledPluginIds).toEqual(['storage-a'])
    expect(activationOrder).toEqual(['storage-a', 'app-state', 'book', 'storage-b', 'app-state', 'book'])
  })

  it('honors nonDisableable only for bundled plugins', async () => {
    const source = new MemoryPluginSource([
      {
        ...plugin('bundled', { activate: vi.fn() }, { nonDisableable: true }),
        origin: 'bundled'
      },
      {
        ...plugin('user', { activate: vi.fn() }, { nonDisableable: true }),
        origin: 'user'
      }
    ])
    const manager = new PluginManager(source, createRuntime(), createLogger(), {
      disabled: ['bundled', 'user']
    })

    await manager.activateAll()

    expect(manager.managedPlugins).toEqual([
      {
        id: 'bundled',
        name: 'bundled',
        version: '1.0.0',
        origin: 'bundled',
        enabledByDefault: true,
        enabled: true,
        active: true,
        nonDisableable: true
      },
      {
        id: 'user',
        name: 'user',
        version: '1.0.0',
        origin: 'user',
        enabledByDefault: true,
        enabled: false,
        active: false,
        nonDisableable: false
      }
    ])
    await expect(manager.setEnabled('bundled', false)).rejects.toThrow('is bundled and cannot be disabled')
  })

  it('leaves default-disabled plugins inactive until enabled', async () => {
    const activate = vi.fn()
    const source = new MemoryPluginSource([plugin('dev-tool', { activate }, { enabledByDefault: false })])
    const manager = new PluginManager(source, createRuntime(), createLogger())

    await manager.activateAll()

    expect(manager.managedPlugins).toMatchObject([
      { id: 'dev-tool', enabledByDefault: false, enabled: false, active: false }
    ])

    await manager.setEnabled('dev-tool', true)
    expect(activate).toHaveBeenCalledOnce()
    expect(manager.managedPlugins).toMatchObject([
      { id: 'dev-tool', enabledByDefault: false, enabled: true, active: true }
    ])
    expect(manager.enabledPluginIds).toEqual(['dev-tool'])
  })
})
