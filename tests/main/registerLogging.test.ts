import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { fromWebContents: vi.fn() },
  ipcMain: { on: vi.fn() },
  shell: { openPath: vi.fn() }
}))

import { DIALOGS_EXTENSION_POINT, SHELL_PROMPTS_SERVICE, type ShellPrompts } from '@tessera/types'
import { LOG_WRITE, LOGS_COMMANDS, LOGS_DIALOG } from '../../shared/logging/types'
import { MENUS_EXTENSION_POINT } from '../../shared/menus/types'
import { SHELL_CONTRIBUTOR_ID } from '../../shared/plugins/manifest'
import { createPluginContext, createPluginRuntime } from '../../core/plugins/PluginContext'
import { registerLogging } from '../../shell/main/logging/registerLogging'
import { ipcMain } from 'electron'

function setup() {
  const runtime = createPluginRuntime()
  const shell = createPluginContext(SHELL_CONTRIBUTOR_ID, runtime).context
  const prompts = { show: vi.fn(async () => undefined) } as unknown as ShellPrompts
  runtime.services.provide(SHELL_CONTRIBUTOR_ID, SHELL_PROMPTS_SERVICE, prompts)
  registerLogging(shell, runtime)
  return { runtime, prompts }
}

describe('application logging registration', () => {
  it('contributes a Help command and built-in Logs dialog', async () => {
    const { runtime, prompts } = setup()

    expect(
      runtime.extensions.getContributions(DIALOGS_EXTENSION_POINT).map(c => (c.impl as { id: string }).id)
    ).toContain(LOGS_DIALOG)
    expect(runtime.extensions.getContributions(MENUS_EXTENSION_POINT).map(c => c.impl)).toContainEqual(
      expect.objectContaining({ kind: 'item', command: LOGS_COMMANDS.show })
    )

    await runtime.commands.execute(LOGS_COMMANDS.show)
    expect(prompts.show).toHaveBeenCalledWith(LOGS_DIALOG)
  })

  it('accepts renderer log messages on the dedicated one-way IPC channel', () => {
    setup()
    expect(ipcMain.on).toHaveBeenCalledWith(LOG_WRITE, expect.any(Function))
  })
})
