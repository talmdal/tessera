import { BrowserWindow } from 'electron'
import type { PluginContext } from '@tessera/types'

export function activate(context: PluginContext) {
  const command = `${context.pluginId}.toggleDevTools`
  const group = `${context.pluginId}.tools`

  context.commands.register(command, () => BrowserWindow.getFocusedWindow()?.webContents.toggleDevTools())
  context.subscriptions.push(
    context.extensions.contribute(context.pluginId, 'shell.menus', group, {
      kind: 'group',
      id: group,
      parent: 'shell.tools',
      order: 10_000
    }),
    context.extensions.contribute(context.pluginId, 'shell.menus', command, {
      kind: 'item',
      id: command,
      label: 'Toggle &Developer Tools',
      parent: 'shell.tools',
      group,
      command,
      accelerator: 'CmdOrCtrl+Shift+I'
    })
  )
}
