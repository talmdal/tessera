// @vitest-environment node
// The font service, the `fonts` option, and the fonts travelling to every window in the theme snapshot.
import { describe, expect, it } from 'vitest'
import { FONTS_EXTENSION_POINT, FONT_ROLES_EXTENSION_POINT } from '@tessera/types'
import type { FontSettings, ThemeSnapshot } from '@tessera/types'
import { FontService } from '../../core/fonts/FontService'
import { OptionsService } from '../../core/options/OptionsService'
import { createMemoryOptionsStore } from '../../core/options/memoryOptionsStore'
import { createPluginContext, createPluginRuntime } from '../../core/plugins/PluginContext'
import { ThemeService } from '../../core/theme/ThemeService'
import { DEFAULT_FONT_SETTINGS, SHELL_FONT_ROLE_IDS } from '../../shared/fonts/roles'
import { SHELL_OPTIONS_DEFAULTS } from '../../shared/options/types'
import { SHELL_CONTRIBUTOR_ID } from '../../shared/plugins/manifest'
import { DEFAULT_THEME_ID, THEMES_EXTENSION_POINT, THEME_CHANGED, THEME_GET } from '../../shared/theme/types'
import { registerFontRoles } from '../../shell/main/fonts/registerFontRoles'
import {
  bindAppearanceToTheme,
  bindFontsToService,
  registerShellOptions
} from '../../shell/main/theme/appearanceOptions'
import { registerTheme } from '../../shell/main/theme/registerTheme'
import { createLogger } from '../helpers/runtime'
import { fakeThemePort, tessera } from '../helpers/theme'

const axis = {
  id: 'charts.axis',
  label: 'Chart axis',
  description: 'Tick labels on a chart',
  defaults: { font: { kind: 'system' }, size: 0.85, weight: 400 },
  lineHeight: 1.2
}

function setup(stored: Record<string, unknown> = {}) {
  const log = createLogger()
  const options = new OptionsService(createMemoryOptionsStore(stored as never), { log })
  const handle = registerShellOptions(options)
  const runtime = createPluginRuntime(undefined, log, options)
  const shell = createPluginContext(SHELL_CONTRIBUTOR_ID, runtime).context
  runtime.extensions.contribute('theme-tessera', THEMES_EXTENSION_POINT, DEFAULT_THEME_ID, tessera())

  const fonts = new FontService(runtime.extensions, { settings: handle.get().fonts, log })
  bindFontsToService(handle, fonts)
  registerFontRoles(shell)
  const theme = new ThemeService(runtime.extensions, fakeThemePort().port, { log })
  bindAppearanceToTheme(handle, theme)
  const host = registerTheme(shell, runtime, theme, fonts)

  const published: ThemeSnapshot[] = []
  runtime.events.subscribe(event => {
    if (event.name === THEME_CHANGED) published.push(event.data as ThemeSnapshot)
  })
  const ask = (windowId: number) => runtime.ipc.dispatch({ channel: THEME_GET }, { windowId })

  return { log, options, handle, runtime, fonts, theme, host, published, ask }
}

describe('the fonts option', () => {
  it('defaults to 13 px, following the system text size, with nothing changed', () => {
    expect(setup().handle.get().fonts).toEqual({ baseSize: 13, followSystemTextSize: true, roles: {} })
  })

  it('fills in the fonts for an options file written before they existed, with no migration', () => {
    const { handle } = setup({
      shell: { version: 2, values: { appearance: { theme: DEFAULT_THEME_ID, mode: 'dark' } } }
    })
    expect(handle.get()).toEqual({ ...SHELL_OPTIONS_DEFAULTS, appearance: { theme: DEFAULT_THEME_ID, mode: 'dark' } })
  })

  it('refuses a commit with bad font settings, naming each problem', () => {
    const { options } = setup()
    const fonts = { ...DEFAULT_FONT_SETTINGS, baseSize: 2, roles: { body: { weight: 1000 } } }
    expect(options.commit('shell', { ...SHELL_OPTIONS_DEFAULTS, fonts })).toEqual([
      'The text size must be 9–24 px',
      'The weight of role "body" must be 100–900, in steps of 100'
    ])
  })

  it("keeps the user's setting for a role nobody contributes now", () => {
    const { options, fonts } = setup()
    const settings: FontSettings = { ...DEFAULT_FONT_SETTINGS, roles: { 'charts.axis': { size: 1.5 } } }
    expect(options.commit('shell', { ...SHELL_OPTIONS_DEFAULTS, fonts: settings })).toEqual([])
    expect(fonts.snapshot().settings).toEqual(settings)
  })
})

describe('FontService', () => {
  it("collects the shell's roles first, then plugins' roles and fonts", () => {
    const { runtime, fonts } = setup()
    runtime.extensions.contribute('charts', FONT_ROLES_EXTENSION_POINT, axis.id, axis)
    runtime.extensions.contribute('fonts-tessera', FONTS_EXTENSION_POINT, 'fonts-tessera.inter', {
      id: 'fonts-tessera.inter',
      family: 'Inter',
      files: [{ path: 'Inter.woff2', weight: [100, 900] }],
      license: 'OFL-1.1',
      copyright: 'Copyright (c) 2016 The Inter Project Authors'
    })

    const snapshot = fonts.snapshot()
    expect(snapshot.roles.map(r => r.id)).toEqual([...SHELL_FONT_ROLE_IDS, 'charts.axis'])
    expect(snapshot.fonts.map(f => f.id)).toEqual(['fonts-tessera.inter'])
    expect(snapshot.textScale).toBe(1)
  })

  it('warns once about an invalid contribution, and skips it', () => {
    const { runtime, fonts, log } = setup()
    runtime.extensions.contribute('charts', FONT_ROLES_EXTENSION_POINT, 'axis', { ...axis, id: 'axis' })
    runtime.extensions.contribute('charts', FONT_ROLES_EXTENSION_POINT, axis.id, axis)

    expect(fonts.snapshot().roles.map(r => r.id)).not.toContain('axis')
    const warnings = log.warn.mock.calls.map(([message]) => message)
    expect(warnings.filter(m => m.includes('"axis"'))).toEqual([
      '[fonts] Font role "axis" must have an id prefixed by "charts."'
    ])
  })

  it('announces a change only when something changed', () => {
    const { fonts } = setup()
    const seen: unknown[] = []
    fonts.onDidChange(snapshot => seen.push(snapshot))

    fonts.applySettings(structuredClone(DEFAULT_FONT_SETTINGS))
    expect(seen).toHaveLength(0)
    fonts.applySettings({ ...DEFAULT_FONT_SETTINGS, baseSize: 15 })
    expect(seen).toHaveLength(1)
  })
})

describe('fonts in the theme snapshot', () => {
  it('answers a window with the font roles and the settings', async () => {
    const { host, ask } = setup()
    await host.attachWindow(1, 'main')

    const answer = (await ask(1)) as { ok: true; data: ThemeSnapshot }
    expect(answer.data.fonts?.settings).toEqual(DEFAULT_FONT_SETTINGS)
    expect(answer.data.fonts?.roles.map(r => r.id)).toEqual([...SHELL_FONT_ROLE_IDS])
    expect(host.snapshotFor(1)?.fonts).toEqual(answer.data.fonts)
  })

  it('publishes a fresh snapshot to every window when the user saves new fonts', async () => {
    const { host, options, published } = setup()
    await host.attachWindow(1, 'main')
    await host.attachWindow(2, 'window-2')

    const fonts = { ...DEFAULT_FONT_SETTINGS, baseSize: 16 }
    expect(options.commit('shell', { ...SHELL_OPTIONS_DEFAULTS, fonts })).toEqual([])

    expect(published.map(s => [s.state.windowId, s.fonts?.settings.baseSize])).toEqual([
      [1, 16],
      [2, 16]
    ])
  })

  it('publishes nothing about fonts when only the theme changes', async () => {
    const { host, options, published } = setup()
    await host.attachWindow(1, 'main')

    options.commit('shell', { ...SHELL_OPTIONS_DEFAULTS, appearance: { theme: DEFAULT_THEME_ID, mode: 'dark' } })
    expect(published.map(s => [s.state.mode, s.fonts?.settings.baseSize])).toEqual([['dark', 13]])
  })

  it('publishes to every window when a plugin contributes a role', async () => {
    const { host, runtime, published } = setup()
    await host.attachWindow(1, 'main')

    runtime.extensions.contribute('charts', FONT_ROLES_EXTENSION_POINT, axis.id, axis)
    expect(published.at(-1)?.fonts?.roles.map(r => r.id)).toContain('charts.axis')
  })
})
