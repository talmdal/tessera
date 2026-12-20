// Contributed fonts in a window: declared to the page under their ids, and waited for before the window is shown.
import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FontsSnapshot, ResolvedFont, ThemeSnapshot } from '@tessera/types'
import { DEFAULT_FONT_SETTINGS, SHELL_FONT_ROLES } from '../../shared/fonts/roles'
import { DEFAULT_THEME, THEME_GET } from '../../shared/theme/types'
import { type FontEnvironment, createFontFaceRegistry } from '../../shell/renderer/theme/contributedFonts'
import { useFontsReady } from '../../shell/renderer/theme/fontsContext'
import { ShellThemeProvider } from '../../shell/renderer/theme/ShellThemeProvider'
import { createFakeRemote } from '../helpers/fakeBridge'

const inter: ResolvedFont = {
  id: 'fonts-tessera.inter',
  family: 'Inter',
  pluginId: 'fonts-tessera',
  files: [
    {
      path: 'fonts/InterVariable.woff2',
      weight: [100, 900],
      url: 'tessera-plugin://fonts-tessera/fonts/InterVariable.woff2'
    }
  ],
  license: 'OFL-1.1',
  copyright: 'Copyright (c) 2016 The Inter Project Authors'
}

const mono: ResolvedFont = {
  ...inter,
  id: 'fonts-tessera.mono',
  family: 'JetBrains Mono',
  files: [
    {
      path: 'fonts/JetBrainsMono-Regular.woff2',
      weight: 400,
      url: 'tessera-plugin://fonts-tessera/fonts/JetBrainsMono-Regular.woff2'
    },
    {
      path: 'fonts/JetBrainsMono-Bold.woff2',
      weight: 700,
      url: 'tessera-plugin://fonts-tessera/fonts/JetBrainsMono-Bold.woff2'
    }
  ]
}

/** A stand-in for the CSS Font Loading API, whose faces load when the test says so. */
function fakeEnvironment() {
  const added = new Set<any>()
  const pending: { family: string; resolve: () => void; reject: (e: Error) => void }[] = []
  const environment: FontEnvironment = {
    fonts: { add: face => (added.add(face), undefined as never), delete: face => added.delete(face) },
    createFace: (family, source, descriptors) =>
      ({
        family,
        source,
        ...descriptors,
        load: () =>
          new Promise<void>((resolve, reject) => {
            pending.push({ family, resolve, reject })
          })
      }) as never
  }
  return { environment, added, pending }
}

afterEach(() => vi.useRealTimers())

describe('createFontFaceRegistry', () => {
  it('declares each file as a face under the font id, with its weight, and removes what goes away', () => {
    const { environment, added } = fakeEnvironment()
    const registry = createFontFaceRegistry(environment)

    registry.sync([inter, mono])
    expect([...added].map(f => [f.family, f.weight, f.display])).toEqual([
      ['fonts-tessera.inter', '100 900', 'block'],
      ['fonts-tessera.mono', '400', 'block'],
      ['fonts-tessera.mono', '700', 'block']
    ])
    expect([...added][0].source).toBe('url("tessera-plugin://fonts-tessera/fonts/InterVariable.woff2") format("woff2")')

    const before = [...added][0]
    registry.sync([inter])
    expect([...added].map(f => f.family)).toEqual(['fonts-tessera.inter'])
    // The same face is kept, not recreated.
    expect([...added][0]).toBe(before)
  })

  it('waits only for the fonts asked for, and treats a failed load as done', async () => {
    const { environment, pending } = fakeEnvironment()
    const registry = createFontFaceRegistry(environment)
    registry.sync([inter, mono])

    let done = false
    const loading = registry.load(['fonts-tessera.mono']).then(() => (done = true))
    expect(pending.map(p => p.family)).toEqual(['fonts-tessera.mono', 'fonts-tessera.mono'])
    pending[0].resolve()
    await Promise.resolve()
    expect(done).toBe(false)
    pending[1].reject(new Error('404'))
    await loading
    expect(done).toBe(true)
  })

  it('gives up after the timeout, so a font that never loads cannot keep a window hidden', async () => {
    vi.useFakeTimers()
    const { environment } = fakeEnvironment()
    const registry = createFontFaceRegistry(environment)
    registry.sync([inter])

    let done = false
    void registry.load(['fonts-tessera.inter'], 3000).then(() => (done = true))
    await vi.advanceTimersByTimeAsync(2999)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toBe(true)
  })

  it('does nothing without the Font Loading API', async () => {
    const registry = createFontFaceRegistry(undefined)
    registry.sync([inter])
    await expect(registry.load(['fonts-tessera.inter'])).resolves.toBeUndefined()
  })
})

describe('ShellThemeProvider: fonts ready', () => {
  const snapshot = (fonts: FontsSnapshot): ThemeSnapshot => ({
    state: { windowId: 1, global: { theme: DEFAULT_THEME.id, mode: 'light' }, theme: DEFAULT_THEME.id, mode: 'light' },
    themes: [DEFAULT_THEME],
    fonts
  })
  const fontsSnapshot = (roles: FontsSnapshot['settings']['roles']): FontsSnapshot => ({
    settings: { ...DEFAULT_FONT_SETTINGS, roles },
    roles: [...SHELL_FONT_ROLES],
    fonts: [inter, mono],
    textScale: 1
  })

  function Ready() {
    return <span data-testid="ready">{String(useFontsReady())}</span>
  }

  it('is ready once the fonts the roles use have loaded, and only those are fetched', async () => {
    const { environment, pending } = fakeEnvironment()
    const { bridge } = createFakeRemote({ [THEME_GET]: 'deferred' })
    render(
      <ShellThemeProvider
        bridge={bridge}
        initial={snapshot(fontsSnapshot({ body: { font: { kind: 'contributed', id: 'fonts-tessera.inter' } } }))}
        fontFaces={createFontFaceRegistry(environment)}
      >
        <Ready />
      </ShellThemeProvider>
    )
    expect(screen.getByTestId('ready').textContent).toBe('false')
    expect(pending.map(p => p.family)).toEqual(['fonts-tessera.inter'])

    await act(async () => pending[0].resolve())
    expect(screen.getByTestId('ready').textContent).toBe('true')
  })

  it('is ready at once when no role uses a contributed font', async () => {
    const { environment, pending } = fakeEnvironment()
    const { bridge } = createFakeRemote({ [THEME_GET]: 'deferred' })
    render(
      <ShellThemeProvider
        bridge={bridge}
        initial={snapshot(fontsSnapshot({}))}
        fontFaces={createFontFaceRegistry(environment)}
      >
        <Ready />
      </ShellThemeProvider>
    )
    await act(async () => {})
    expect(screen.getByTestId('ready').textContent).toBe('true')
    expect(pending).toEqual([])
  })
})
