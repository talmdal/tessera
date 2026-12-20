// Font roles in the MUI theme: one variant per role, MUI's variants as aliases, component defaults, and roleSx.
import { render, screen } from '@testing-library/react'
import { ThemeProvider } from '@mui/material'
import { Box, Typography, roleSx, strongWeight } from '@tessera/ui'
import { describe, expect, it } from 'vitest'
import type { FontsSnapshot, ThemeSnapshot } from '@tessera/types'
import { DEFAULT_FONT_SETTINGS, SHELL_FONT_ROLES, SHELL_FONT_ROLE_IDS } from '../../shared/fonts/roles'
import { DEFAULT_THEME, THEME_GET } from '../../shared/theme/types'
import { createShellTheme } from '../../shell/renderer/theme/createShellTheme'
import { useWindowFonts } from '../../shell/renderer/theme/fontsContext'
import { ShellThemeProvider } from '../../shell/renderer/theme/ShellThemeProvider'
import { createFakeRemote } from '../helpers/fakeBridge'

const fonts = (over: Partial<FontsSnapshot['settings']> = {}, extra: Partial<FontsSnapshot> = {}): FontsSnapshot => ({
  settings: { ...structuredClone(DEFAULT_FONT_SETTINGS), ...over },
  roles: [...SHELL_FONT_ROLES],
  fonts: [],
  textScale: 1,
  ...extra
})

const typographyOf = (snapshot?: FontsSnapshot) =>
  createShellTheme(DEFAULT_THEME, 'light', { fonts: snapshot }).typography as unknown as Record<string, any>

describe('createShellTheme: font roles', () => {
  it('has a variant for every shell role', () => {
    const typography = typographyOf()
    for (const id of SHELL_FONT_ROLE_IDS)
      expect(typography[id]).toMatchObject({ fontSize: expect.stringMatching(/px$/) })
    expect(typography.body).toMatchObject({ fontSize: '13px', fontWeight: 400 })
    expect(typography.fontSize).toBe(13)
  })

  it("makes MUI's own variants aliases of a role", () => {
    const t = typographyOf()
    const pick = (style: any) => ({
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      fontFamily: style.fontFamily
    })
    expect(pick(t.h6)).toEqual(pick(t.title))
    expect(pick(t.h5)).toEqual(pick(t.title))
    expect(pick(t.subtitle1)).toEqual(pick(t.heading))
    expect(pick(t.subtitle2)).toEqual(pick(t.heading))
    expect(pick(t.body1)).toEqual(pick(t.body))
    expect(pick(t.body2)).toEqual(pick(t.body))
    expect(pick(t.overline)).toEqual(pick(t.caption))
    expect(pick(t.button)).toEqual(pick(t.control))
    expect(t.button.textTransform).toBe('none')
    // MUI's overline keeps its capitals.
    expect(t.overline.textTransform).toBe('uppercase')
  })

  it("follows the user's settings, and adds a plugin's roles", () => {
    const axis = {
      ...SHELL_FONT_ROLES[0],
      id: 'charts.axis',
      defaults: { font: { kind: 'system' as const }, size: 0.5, weight: 300 }
    }
    const t = typographyOf(
      fonts({ baseSize: 20, roles: { body: { weight: 500 } } }, { roles: [...SHELL_FONT_ROLES, axis] })
    )
    expect(t.body).toMatchObject({ fontSize: '20px', fontWeight: 500 })
    expect(t.body2).toMatchObject({ fontSize: '20px', fontWeight: 500 })
    expect(t['charts.axis']).toMatchObject({ fontSize: '10px', fontWeight: 300 })
    expect(t.fontSize).toBe(20)
  })

  it('gives menus the menu role and column headers the label role', () => {
    const { components } = createShellTheme(DEFAULT_THEME, 'light', {
      fonts: fonts({ roles: { menu: { weight: 300 } } })
    })
    expect((components?.MuiMenuItem?.styleOverrides as any).root).toMatchObject({ fontWeight: 300 })
    expect((components?.MuiTableCell?.styleOverrides as any).head).toMatchObject({ fontWeight: 500 })
  })

  it('renders each role as an element that fits it', () => {
    const theme = createShellTheme(DEFAULT_THEME, 'light')
    render(
      <ThemeProvider theme={theme}>
        <Typography variant="title">Accounts</Typography>
        <Typography variant="heading">Recent</Typography>
        <Typography variant="register">Groceries</Typography>
      </ThemeProvider>
    )
    expect(screen.getByText('Accounts').tagName).toBe('H2')
    expect(screen.getByText('Recent').tagName).toBe('H6')
    expect(screen.getByText('Groceries').tagName).toBe('SPAN')
  })
})

describe('roleSx', () => {
  const theme = createShellTheme(DEFAULT_THEME, 'light')
  const styleOf = (sx: unknown) => (sx as (t: typeof theme) => any)(theme)

  it("is a role's style, or its strong form", () => {
    expect(styleOf(roleSx('register'))).toMatchObject({
      fontSize: '13px',
      fontWeight: 400,
      fontVariantNumeric: 'tabular-nums'
    })
    expect(styleOf(roleSx('register', { strong: true })).fontWeight).toBe(600)
    expect(styleOf(roleSx('heading', { strong: true })).fontWeight).toBe(800)
  })

  it('falls back to body for a role nobody contributed', () => {
    expect(styleOf(roleSx('gone.role'))).toEqual(styleOf(roleSx('body')))
  })

  it('applies through sx', () => {
    render(
      <ThemeProvider theme={theme}>
        <Box sx={roleSx('figures', { strong: true })}>1,204.55</Box>
      </ThemeProvider>
    )
    expect(getComputedStyle(screen.getByText('1,204.55')).fontWeight).toBe('600')
  })

  it('makes emphasis at least semibold and two steps bolder, never past 900', () => {
    expect([100, 400, 500, 600, 800].map(strongWeight)).toEqual([600, 600, 700, 800, 900])
  })
})

describe('ShellThemeProvider: fonts', () => {
  const snapshot = (font: FontsSnapshot): ThemeSnapshot => ({
    state: { windowId: 1, global: { theme: DEFAULT_THEME.id, mode: 'light' }, theme: DEFAULT_THEME.id, mode: 'light' },
    themes: [DEFAULT_THEME],
    fonts: font
  })

  function Probe() {
    const windowFonts = useWindowFonts()
    return (
      <>
        <span data-testid="base">{windowFonts?.settings.baseSize}</span>
        <Typography variant="body">Body text</Typography>
      </>
    )
  }

  it('builds the theme from the snapshot fonts and offers them to previews', () => {
    const initial = snapshot(fonts({ baseSize: 18 }))
    const { bridge } = createFakeRemote({ [THEME_GET]: 'deferred' })
    render(
      <ShellThemeProvider bridge={bridge} initial={initial}>
        <Probe />
      </ShellThemeProvider>
    )
    expect(screen.getByTestId('base').textContent).toBe('18')
    expect(getComputedStyle(screen.getByText('Body text')).fontSize).toBe('18px')
  })
})
