import { describe, expect, it, vi } from 'vitest'
import { createPluginContext } from '../../core/plugins/PluginContext'
import { MENU_BAR_CHANGED, MENU_BAR_LIST, MENUS_EXTENSION_POINT, MenuContribution } from '../../shared/menus/types'
import { registerCoreMenus } from '../../shell/main/menus/coreMenus'
import { registerMenuBarIpc } from '../../shell/main/menus/menuBarIpc'
import { createRuntime } from '../helpers/runtime'

function setup(
  extra: MenuContribution[] = [],
  registerCommands?: (context: ReturnType<typeof createPluginContext>['context']) => void
) {
  const runtime = createRuntime()
  const shell = createPluginContext('shell', runtime).context
  registerCoreMenus(shell)
  const plugin = createPluginContext('p', runtime)
  registerCommands?.(plugin.context)
  for (const contribution of extra) {
    plugin.context.extensions.contribute('p', MENUS_EXTENSION_POINT, contribution.id, contribution)
  }

  const publish = vi.fn()
  registerMenuBarIpc(shell, publish, runtime.logger)
  const list = () => runtime.ipc.dispatch({ channel: MENU_BAR_LIST })
  return { runtime, plugin, publish, list }
}

describe('renderer menu bar IPC', () => {
  it('resolves contributed menus and exposes whether their commands are enabled', async () => {
    const { list } = setup(
      [
        { kind: 'menu', id: 'p.menu', label: '&Reports' },
        { kind: 'item', id: 'p.item', label: '&Open report', parent: 'p.menu', command: 'p.open' }
      ],
      context => context.commands.register('p.open', () => {})
    )

    const response = await list()
    expect(response).toMatchObject({
      ok: true,
      data: {
        menus: [
          { id: 'shell.file' },
          { id: 'p.menu', children: [{ type: 'item', id: 'p.item', command: 'p.open' }] },
          { id: 'shell.tools' },
          { id: 'shell.help' }
        ],
        enabledCommands: { 'p.open': true }
      }
    })
  })

  it('publishes only when menu structure or command enablement changes', async () => {
    const { runtime, plugin, publish } = setup(
      [{ kind: 'item', id: 'p.item', label: 'Open', parent: 'shell.tools', command: 'p.open' }],
      context => context.commands.register('p.open', () => {}, { enablement: 'p.ready' })
    )
    expect(publish).not.toHaveBeenCalled()

    plugin.context.contextKeys.set('p.unrelated', true)
    expect(publish).not.toHaveBeenCalled()

    plugin.context.contextKeys.set('p.ready', true)
    expect(publish).toHaveBeenCalledWith(MENU_BAR_CHANGED)

    runtime.extensions.contribute('later', MENUS_EXTENSION_POINT, 'later.menu', {
      kind: 'menu',
      id: 'later.menu',
      label: 'Later'
    })
    runtime.extensions.contribute('later', MENUS_EXTENSION_POINT, 'later.item', {
      kind: 'item',
      id: 'later.item',
      label: 'Later action',
      parent: 'later.menu',
      command: 'later.action'
    })
    expect(publish).toHaveBeenCalledTimes(2)
    expect(publish).toHaveBeenLastCalledWith(MENU_BAR_CHANGED)
  })
})
