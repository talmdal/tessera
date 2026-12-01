import { BrowserWindow, ipcMain, shell as electronShell } from 'electron'
import type { DialogContribution, PluginContext, PluginRuntime, ShellPrompts } from '@tessera/types'
import { DIALOGS_EXTENSION_POINT, SHELL_PROMPTS_SERVICE } from '@tessera/types'
import { HELP_MENU, MENUS_EXTENSION_POINT, type MenuContribution } from '../../../shared/menus/types'
import {
  isLogRecord,
  LOG_LIST,
  LOG_OPEN_FOLDER,
  LOG_WRITE,
  LOGS_COMMANDS,
  LOGS_DIALOG,
  LOGS_DIALOG_MODULE
} from '../../../shared/logging/types'
import { getLogDirectory, LOG_MAX_LINES, readRecentLogLines, writeLogRecord } from './LogManager'

const DIALOG: DialogContribution = {
  id: LOGS_DIALOG,
  title: 'Logs',
  module: LOGS_DIALOG_MODULE,
  size: 'lg'
}

const MENU: MenuContribution[] = [
  { kind: 'group', id: 'shell.logs', parent: HELP_MENU, order: 8_900 },
  {
    kind: 'item',
    id: 'shell.help.logs',
    label: 'Show &Logs…',
    parent: HELP_MENU,
    group: 'shell.logs',
    command: LOGS_COMMANDS.show
  }
]

const clip = (value: string, limit: number) => (value.length > limit ? `${value.slice(0, limit)}…` : value)

export function registerLogging(shell: PluginContext, runtime: Pick<PluginRuntime, 'services'>) {
  shell.extensions.contribute(shell.pluginId, DIALOGS_EXTENSION_POINT, DIALOG.id, DIALOG)
  for (const contribution of MENU) {
    shell.extensions.contribute(shell.pluginId, MENUS_EXTENSION_POINT, contribution.id, contribution)
  }

  ipcMain.on(LOG_WRITE, (event, value: unknown) => {
    if (!isLogRecord(value)) {
      writeLogRecord({
        level: 'warn',
        source: 'logging.ipc',
        message: 'Ignored malformed log message from renderer'
      })
      return
    }
    const windowId = BrowserWindow.fromWebContents(event.sender)?.id
    const source = windowId === undefined ? value.source : `${value.source} (window ${windowId})`
    writeLogRecord({
      ...value,
      source: clip(source, 128),
      message: clip(value.message, 16_000),
      ...(value.detail !== undefined && { detail: clip(value.detail, 32_000) })
    })
  })

  shell.ipc.register(LOG_LIST, () => readRecentLogLines(LOG_MAX_LINES))
  shell.ipc.register(LOG_OPEN_FOLDER, async () => {
    const error = await electronShell.openPath(getLogDirectory())
    if (error) throw new Error(`Could not open the log folder: ${error}`)
  })
  shell.commands.register(LOGS_COMMANDS.show, async () => {
    const prompts = runtime.services.get<ShellPrompts>(SHELL_PROMPTS_SERVICE)
    await prompts.show(LOGS_DIALOG)
  })
}
