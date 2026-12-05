import type { Logger, PluginContext } from '@tessera/types'
import { normalizeMenuNodes } from '../../../shared/menus/normalize'
import { resolveMenus } from '../../../shared/menus/resolveMenus'
import {
  MENU_BAR_CHANGED,
  MENU_BAR_LIST,
  MENUS_EXTENSION_POINT,
  MenuBarSnapshot,
  MenuNode,
  isReservedTopLevelMenu
} from '../../../shared/menus/types'

/**
 * Shares the resolved menu model and command enablement with the renderer.
 * The menu structure is refreshed when contributions change; command state
 * changes only trigger an event when a displayed item's state actually flips.
 */
export function registerMenuBarIpc(shell: PluginContext, publish: (event: string) => void, log: Logger) {
  const describe = () => {
    const { menus, diagnostics } = resolveMenus(
      shell.extensions.getContributions(MENUS_EXTENSION_POINT).map(contribution => contribution.impl)
    )
    const visibleMenus = menus
      .map(menu => ({ ...menu, children: normalizeMenuNodes(menu.children) }))
      .filter(menu => menu.children.length > 0 || isReservedTopLevelMenu(menu.id))
    const commands = new Set(visibleMenus.flatMap(collectCommands))
    const enabledCommands = Object.fromEntries(
      [...commands].map(command => [command, shell.commands.isEnabled(command)])
    )
    return {
      snapshot: { menus: visibleMenus, enabledCommands } satisfies MenuBarSnapshot,
      diagnostics
    }
  }

  const signature = () => JSON.stringify(describe().snapshot)
  let last = signature()

  shell.ipc.register(MENU_BAR_LIST, () => {
    const { snapshot, diagnostics } = describe()
    for (const message of diagnostics) log.warn(`[menus] ${message}`)
    return snapshot
  })

  const announceIfChanged = () => {
    const next = signature()
    if (next === last) return
    last = next
    publish(MENU_BAR_CHANGED)
  }

  shell.subscriptions.push(
    shell.extensions.onDidChange(({ point }) => {
      if (point !== MENUS_EXTENSION_POINT) return
      const { diagnostics } = describe()
      for (const message of diagnostics) log.warn(`[menus] ${message}`)
      announceIfChanged()
    }),
    shell.commands.onDidChange(announceIfChanged)
  )
}

function collectCommands(node: MenuNode): string[] {
  if (node.type === 'item') return [node.command]
  if (node.type === 'submenu') return node.children.flatMap(collectCommands)
  return []
}
