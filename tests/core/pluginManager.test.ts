import { describe, it, expect, vi } from 'vitest'
import { PluginContext } from '../../core/plugins/PluginContext'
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

  it('rejects a non-boolean devModeOnly manifest field', async () => {
    const activate = vi.fn()
    const log = createLogger()
    const manager = new PluginManager(
      new MemoryPluginSource([plugin('alpha', { activate }, { devModeOnly: 'true' })]),
      createRuntime(),
      log
    )

    await manager.activateAll()

    expect(activate).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('devModeOnly must be a boolean'))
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
})
