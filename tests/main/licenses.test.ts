// Help ▸ Licences… in the main process: reading the shell's and the plugins' declared texts, and the list it serves.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DIALOGS_EXTENSION_POINT, SHELL_PROMPTS_SERVICE } from '@tessera/types'
import type { FontsSnapshot } from '@tessera/types'
import { createPluginContext, createPluginRuntime } from '../../core/plugins/PluginContext'
import { DEFAULT_FONT_SETTINGS } from '../../shared/fonts/roles'
import { LICENSES_COMMANDS, LICENSES_DIALOG, LICENSES_LIST, type LicenseList } from '../../shared/licenses/list'
import { MENUS_EXTENSION_POINT } from '../../shared/menus/types'
import {
  MAX_LICENSE_TEXT_BYTES,
  readLicenseText,
  readShellDeclarations,
  registerLicenses
} from '../../shell/main/licenses/registerLicenses'
import { createLogger, manifest } from '../helpers/runtime'

let dir: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tessera-licenses-'))
})
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
  fs.writeFileSync(path.join(dir, file), text)
}

describe('reading a declared licence text', () => {
  it('reads a file inside the folder', () => {
    write('plugin/LICENSE', 'MIT terms')
    expect(readLicenseText(path.join(dir, 'plugin'), 'LICENSE', createLogger())).toBe('MIT terms')
  })

  it('never reads outside the folder', () => {
    write('secret.txt', 'not a licence')
    fs.mkdirSync(path.join(dir, 'plugin'))
    const log = createLogger()
    expect(readLicenseText(path.join(dir, 'plugin'), '../secret.txt', log)).toBeUndefined()
    expect(readLicenseText(path.join(dir, 'plugin'), path.join(dir, 'secret.txt'), log)).toBeUndefined()
  })

  it('refuses a file too large to be a licence, and says so', () => {
    write('big.txt', 'x'.repeat(MAX_LICENSE_TEXT_BYTES + 1))
    const log = createLogger()
    expect(readLicenseText(dir, 'big.txt', log)).toBeUndefined()
    expect(log.warn).toHaveBeenCalledWith(expect.stringMatching(/too large/))
  })

  it('says so when a file is missing', () => {
    const log = createLogger()
    expect(readLicenseText(dir, 'gone.txt', log)).toBeUndefined()
    expect(log.warn).toHaveBeenCalledWith(expect.stringMatching(/Could not read/))
  })
})

describe('the shell’s declarations', () => {
  it('are what the build wrote', () => {
    write('shell.json', JSON.stringify({ license: 'MIT', licenses: [{ id: 'MIT', file: 'MIT.txt' }] }))
    expect(readShellDeclarations(dir, createLogger())).toEqual({
      license: 'MIT',
      licenses: [{ id: 'MIT', file: 'MIT.txt' }]
    })
  })

  it('are empty, with a warning, when the build has not written them or wrote nonsense', () => {
    const log = createLogger()
    expect(readShellDeclarations(dir, log)).toEqual({})
    write('shell.json', JSON.stringify({ licenses: [{ id: 'MIT', file: '../../etc/passwd' }] }))
    expect(readShellDeclarations(dir, log)).toEqual({})
    expect(log.warn).toHaveBeenCalledTimes(2)
  })
})

describe('Help ▸ Licences…', () => {
  function setup() {
    const log = createLogger()
    const runtime = createPluginRuntime(undefined, log)
    const shell = createPluginContext('shell', runtime).context
    const show = vi.fn(async () => undefined)
    runtime.services.provide('shell', SHELL_PROMPTS_SERVICE, { show } as never)

    write(
      'shell/shell.json',
      JSON.stringify({
        license: 'MIT',
        copyright: 'Copyright (c) 2026 Tim Almdal',
        licenseFile: 'LICENSE.txt',
        licenses: [{ id: 'MIT', file: 'MIT.txt' }],
        notices: [{ name: 'react', license: 'MIT', version: '18.3.1', copyright: 'Copyright (c) Meta' }]
      })
    )
    write('shell/LICENSE.txt', 'MIT License\n\nCopyright (c) 2026 Tim Almdal\n\nPermission is hereby granted.')
    write('shell/MIT.txt', 'MIT License\n\nCopyright (c) Meta\n\nPermission is hereby granted.')
    write(
      'fonts/renderer/OFL.txt',
      'Copyright 2016 The Inter Project Authors\n\nThis Font Software is licensed under the OFL.'
    )
    const plugins = [
      {
        manifest: {
          ...manifest('fonts-tessera', { name: 'Tessera Fonts' }),
          licenses: [{ id: 'OFL-1.1', file: 'renderer/OFL.txt' }]
        },
        location: path.join(dir, 'fonts'),
        origin: 'bundled'
      },
      {
        manifest: { ...manifest('charts', { name: 'Charts' }), license: 'Apache-2.0' },
        location: path.join(dir, 'charts')
      }
    ]
    const fonts: FontsSnapshot = {
      settings: DEFAULT_FONT_SETTINGS,
      roles: [],
      textScale: 1,
      fonts: [
        {
          id: 'fonts-tessera.inter',
          family: 'Inter',
          pluginId: 'fonts-tessera',
          license: 'OFL-1.1',
          copyright: 'Copyright 2016 The Inter Project Authors',
          files: []
        }
      ]
    }
    registerLicenses(shell, runtime, {
      shellDir: path.join(dir, 'shell'),
      appName: 'Tessera',
      appVersion: '0.1.0',
      plugins: () => plugins as never,
      fonts: () => fonts,
      log
    })
    const list = async () => {
      const reply = await runtime.ipc.dispatch({ channel: LICENSES_LIST }, { windowId: 1 })
      if (!reply.ok) throw new Error(reply.error.message)
      return reply.data as LicenseList
    }
    return { runtime, show, list }
  }

  it('is a dialog in a group of its own on the Help menu, above About', async () => {
    const { runtime, show } = setup()
    expect(runtime.extensions.getContributions(DIALOGS_EXTENSION_POINT).map(c => c.id)).toContain(LICENSES_DIALOG)
    expect(runtime.extensions.getContributions(MENUS_EXTENSION_POINT).map(c => c.impl)).toContainEqual(
      expect.objectContaining({ id: 'shell.help.licenses', group: 'shell.licenses', command: LICENSES_COMMANDS.show })
    )
    const order = (id: string) =>
      (runtime.extensions.getContributions(MENUS_EXTENSION_POINT).find(c => c.id === id)?.impl as { order?: number })
        ?.order
    // About's group is the shell's, which sorts last (SHELL_GROUP_ORDER); this one comes just before it.
    expect(order('shell.licenses')).toBeGreaterThan(9_000) // below Problems
    expect(order('shell.licenses')).toBeLessThan(10_000)

    await runtime.commands.execute(LICENSES_COMMANDS.show)
    expect(show).toHaveBeenCalledWith(LICENSES_DIALOG)
  })

  it('gives Tessera’s own licence whole, then its libraries, the fonts and the plugins the user installed, by licence', async () => {
    const { application, groups } = await setup().list()

    expect(application).toEqual({
      name: 'Tessera',
      version: '0.1.0',
      license: 'MIT',
      copyright: 'Copyright (c) 2026 Tim Almdal',
      text: 'MIT License\n\nCopyright (c) 2026 Tim Almdal\n\nPermission is hereby granted.'
    })
    expect(groups.map(g => g.license)).toEqual(['Apache-2.0', 'MIT', 'OFL-1.1'])
    expect(groups[0]).toEqual({ license: 'Apache-2.0', items: [{ name: 'Charts', kind: 'plugin', version: '1.0.0' }] })
    expect(groups[1]).toEqual({
      license: 'MIT',
      text: 'MIT License\n\nPermission is hereby granted.',
      items: [{ name: 'react', kind: 'library', version: '18.3.1', copyright: 'Copyright (c) Meta' }]
    })
    expect(groups[2]).toEqual({
      license: 'OFL-1.1',
      text: 'This Font Software is licensed under the OFL.',
      items: [
        { name: 'Inter', kind: 'font', copyright: 'Copyright 2016 The Inter Project Authors', from: 'Tessera Fonts' }
      ]
    })
  })
})
