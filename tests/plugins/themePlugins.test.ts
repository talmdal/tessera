// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { PluginContext } from '@tessera/types'
import { PluginManager } from '../../core/plugins/PluginManager'
import { createPluginRuntime } from '../../core/plugins/PluginContext'
import { DEFAULT_THEME_ID, THEMES_EXTENSION_POINT } from '../../shared/theme/types'
import { resolveThemes } from '../../shared/theme/resolveThemes'
import { activate as activateMidnight } from '../../plugins/theme-midnight/src/privileged/index'
import { activate as activateSunrise } from '../../plugins/theme-sunrise/src/privileged/index'
import { activate as activateTessera } from '../../plugins/theme-tessera/src/privileged/index'
import { createLogger, MemoryPluginSource } from '../helpers/runtime'

const plugin = (id: string, activate: (context: PluginContext) => void) => ({
  location: path.resolve(__dirname, `../../plugins/${id}`),
  manifest: JSON.parse(readFileSync(path.resolve(__dirname, `../../plugins/${id}/manifest.json`), 'utf8')),
  module: { activate }
})

function setup(disabled: string[] = []) {
  const runtime = createPluginRuntime()
  const log = createLogger()
  const source = new MemoryPluginSource([
    plugin('theme-tessera', activateTessera),
    plugin('theme-sunrise', activateSunrise),
    plugin('theme-midnight', activateMidnight)
  ])
  const manager = new PluginManager(source, runtime, log, { disabled })
  return { runtime, manager }
}

describe('independent theme plugins', () => {
  it('loads both themes by default and validates their contributions', async () => {
    const { runtime, manager } = setup()

    const active = await manager.activateAll()
    const { themes, diagnostics } = resolveThemes(runtime.extensions.getContributions(THEMES_EXTENSION_POINT))

    expect(active.map(manifest => manifest.id)).toEqual([
      'theme-tessera',
      'theme-sunrise',
      'theme-midnight'
    ])
    expect(diagnostics).toEqual([])
    expect(themes.map(theme => theme.id)).toEqual([
      DEFAULT_THEME_ID,
      'theme-sunrise.sunrise',
      'theme-midnight.midnight'
    ])
    expect(themes[0]).toMatchObject({ label: 'Tessera', light: expect.any(Object), dark: expect.any(Object) })
    expect(themes[1]).toMatchObject({ label: 'Sunrise', light: expect.any(Object), dark: expect.any(Object) })
    expect(themes[2]).toMatchObject({ label: 'Midnight', dark: expect.any(Object) })
    expect(themes[2].light).toBeUndefined()
  })

  it('can disable one theme plugin while keeping the other', async () => {
    const { runtime, manager } = setup(['theme-sunrise'])

    const active = await manager.activateAll()
    const { themes, diagnostics } = resolveThemes(runtime.extensions.getContributions(THEMES_EXTENSION_POINT))

    expect(active.map(manifest => manifest.id)).toEqual(['theme-tessera', 'theme-midnight'])
    expect(diagnostics).toEqual([])
    expect(themes.map(theme => theme.id)).toEqual([DEFAULT_THEME_ID, 'theme-midnight.midnight'])
  })
})
