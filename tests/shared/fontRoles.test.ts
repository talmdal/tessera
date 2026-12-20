// Font roles: the user's settings, the role and font contributions, and how a role becomes a CSS style.
// See docs/font-roles-design.md.
import { describe, expect, it } from 'vitest'
import type { FontDescriptor, FontRoleDescriptor, FontsSnapshot } from '@tessera/types'
import { resolveFontFaces, resolveFontRoles } from '../../shared/fonts/resolveFonts'
import {
  DEFAULT_FONT_SETTINGS,
  SHELL_FONT_ROLES,
  SHELL_FONT_ROLE_IDS,
  fontSettingsProblems
} from '../../shared/fonts/roles'
import { FONT_STACK, MONO_STACK, roleStyles, usedContributedFonts } from '../../shared/fonts/roleStyles'

const url = (pluginId: string, path: string) => `tessera-plugin://${pluginId}/${path}`

const shellRoles = () => SHELL_FONT_ROLES.map(impl => ({ contributor: 'shell', impl }))

const axis = (over: Partial<FontRoleDescriptor> = {}): FontRoleDescriptor => ({
  id: 'charts.axis',
  label: 'Chart axis',
  description: 'Tick labels on a chart',
  defaults: { font: { kind: 'system' }, size: 0.85, weight: 400 },
  lineHeight: 1.2,
  ...over
})

const inter = (over: Partial<FontDescriptor> = {}): FontDescriptor => ({
  id: 'fonts-tessera.inter',
  family: 'Inter',
  files: [{ path: 'fonts/InterVariable.woff2', weight: [100, 900] }],
  license: 'OFL-1.1',
  copyright: 'Copyright (c) 2016 The Inter Project Authors',
  ...over
})

const snapshot = (over: Partial<FontsSnapshot> = {}): FontsSnapshot => ({
  settings: structuredClone(DEFAULT_FONT_SETTINGS),
  roles: [...SHELL_FONT_ROLES],
  fonts: [],
  textScale: 1,
  ...over
})

describe('the shell font roles', () => {
  it('has one descriptor per role id, in order, and every one is a valid contribution', () => {
    expect(SHELL_FONT_ROLES.map(r => r.id)).toEqual([...SHELL_FONT_ROLE_IDS])
    expect(resolveFontRoles(shellRoles()).diagnostics).toEqual([])
  })

  it('gives tabular figures to the roles that show amounts, and monospace to code', () => {
    const features = Object.fromEntries(SHELL_FONT_ROLES.map(r => [r.id, r.features ?? {}]))
    expect(features.register).toEqual({ tabularFigures: true })
    expect(features.figures).toEqual({ tabularFigures: true })
    expect(features.code).toEqual({ monospace: true })
    expect(features.body).toEqual({})
  })
})

describe('fontSettingsProblems', () => {
  it('accepts the defaults and a full set of changes', () => {
    expect(fontSettingsProblems(DEFAULT_FONT_SETTINGS)).toEqual([])
    expect(
      fontSettingsProblems({
        baseSize: 16,
        followSystemTextSize: false,
        roles: {
          body: { font: { kind: 'contributed', id: 'fonts-tessera.inter' }, size: 1.1, weight: 500 },
          code: { font: { kind: 'installed', family: 'Fira Code' } },
          title: { font: { kind: 'system' } },
          // A role nobody contributes (yet) is kept: its plugin may arrive later.
          'charts.axis': { size: 0.8 }
        }
      })
    ).toEqual([])
  })

  it('names each problem', () => {
    expect(
      fontSettingsProblems({
        baseSize: 40,
        followSystemTextSize: 'yes',
        roles: {
          body: { size: 3, weight: 450, colour: 'red' },
          code: { font: { kind: 'installed', family: 'Evil"; } body { color: red' } },
          title: { font: { kind: 'web', url: 'x' } }
        }
      })
    ).toEqual([
      'The text size must be 9–24 px',
      'Following the system text size must be true or false',
      'The font role "body" has an unknown field "colour"',
      'The size of role "body" must be 0.5–2.5 times the text size',
      'The weight of role "body" must be 100–900, in steps of 100',
      `The font of role "code" has a family name with characters a font name can't have`,
      'The font of role "title" has an unknown kind "web"; use system, contributed or installed'
    ])
    expect(fontSettingsProblems(undefined)).toEqual(['The font settings must be an object'])
  })
})

describe('resolveFontRoles', () => {
  it("puts the shell's roles first, then each plugin's in its own order", () => {
    const { roles, diagnostics } = resolveFontRoles([
      { contributor: 'charts', impl: axis({ id: 'charts.legend', order: 2 }) },
      { contributor: 'charts', impl: axis({ order: 1 }) },
      ...shellRoles()
    ])
    expect(diagnostics).toEqual([])
    expect(roles.map(r => r.id)).toEqual([...SHELL_FONT_ROLE_IDS, 'charts.axis', 'charts.legend'])
  })

  it('keeps plain ids for the shell and prefixed ids for plugins', () => {
    const { roles, diagnostics } = resolveFontRoles([
      { contributor: 'charts', impl: axis({ id: 'axis' }) },
      { contributor: 'charts', impl: axis({ id: 'other.axis' }) },
      { contributor: 'shell', impl: axis({ id: 'shell.axis' }) }
    ])
    expect(roles).toEqual([])
    expect(diagnostics).toEqual([
      'Font role "axis" must have an id prefixed by "charts."',
      'Font role "other.axis" must have an id prefixed by "charts."',
      'Font role "shell.axis" from the shell must have a plain id'
    ])
  })

  it('rejects a role that is incomplete, out of bounds or has unknown fields; the first of an id wins', () => {
    const { roles, diagnostics } = resolveFontRoles([
      { contributor: 'charts', impl: axis() },
      { contributor: 'charts', impl: axis({ label: 'Second' }) },
      { contributor: 'charts', impl: axis({ id: 'charts.a', label: '' }) },
      {
        contributor: 'charts',
        impl: axis({ id: 'charts.b', defaults: { font: { kind: 'system' }, size: 9, weight: 400 } })
      },
      {
        contributor: 'charts',
        impl: axis({ id: 'charts.c', defaults: { font: { kind: 'system' }, size: 1, weight: 450 } })
      },
      { contributor: 'charts', impl: axis({ id: 'charts.d', lineHeight: 10 }) },
      { contributor: 'charts', impl: axis({ id: 'charts.e', features: { italic: true } as never }) },
      { contributor: 'charts', impl: { ...axis({ id: 'charts.f' }), colour: 'red' } }
    ])
    expect(roles.map(r => [r.id, r.label])).toEqual([['charts.axis', 'Chart axis']])
    expect(diagnostics).toEqual([
      'Duplicate font role id "charts.axis" ignored',
      'Font role "charts.a" is missing a label',
      `Font role "charts.b"'s default size must be 0.5–2.5 times the text size`,
      `Font role "charts.c"'s default weight must be 100–900, in steps of 100`,
      `Font role "charts.d"'s line height must be 0.8–3`,
      'Font role "charts.e" has an unknown feature "italic"',
      'Font role "charts.f" has an unknown field "colour"'
    ])
  })
})

describe('resolveFontFaces', () => {
  it('accepts a font with a licence and woff2 files inside its folder', () => {
    const { fonts, diagnostics } = resolveFontFaces(
      [
        { contributor: 'fonts-tessera', impl: inter() },
        {
          contributor: 'fonts-tessera',
          impl: inter({
            id: 'fonts-tessera.mono',
            family: 'JetBrains Mono',
            monospace: true,
            files: [{ path: 'a.woff2', weight: 400 }]
          })
        }
      ],
      url
    )
    expect(diagnostics).toEqual([])
    expect(fonts.map(f => f.id)).toEqual(['fonts-tessera.inter', 'fonts-tessera.mono'])
  })

  it('names the contributing plugin and the URL each file is served from', () => {
    const { fonts } = resolveFontFaces([{ contributor: 'fonts-tessera', impl: inter() }], url)
    expect(fonts[0]).toMatchObject({
      pluginId: 'fonts-tessera',
      files: [
        {
          path: 'fonts/InterVariable.woff2',
          weight: [100, 900],
          url: 'tessera-plugin://fonts-tessera/fonts/InterVariable.woff2'
        }
      ]
    })
  })

  it('rejects a font with no licence, a path outside its folder, an italic face or another format', () => {
    const file = (over: object) => ({ path: 'Inter.woff2', weight: 400, ...over })
    const { fonts, diagnostics } = resolveFontFaces(
      [
        { contributor: 'p', impl: inter({ id: 'p.a', license: '' }) },
        { contributor: 'p', impl: inter({ id: 'p.b', copyright: ' ' }) },
        { contributor: 'p', impl: inter({ id: 'p.c', files: [file({ path: '../other/Inter.woff2' })] }) },
        { contributor: 'p', impl: inter({ id: 'p.d', files: [file({ path: '/etc/Inter.woff2' })] }) },
        { contributor: 'p', impl: inter({ id: 'p.e', files: [file({ path: 'Inter.ttf' })] }) },
        { contributor: 'p', impl: inter({ id: 'p.f', files: [file({ style: 'italic' })] }) },
        { contributor: 'p', impl: inter({ id: 'p.g', files: [file({ weight: [700, 100] })] }) },
        { contributor: 'p', impl: inter({ id: 'p.h', files: [] }) },
        { contributor: 'p', impl: inter() }
      ],
      url
    )
    expect(fonts).toEqual([])
    expect(diagnostics).toEqual([
      'Font "p.a" needs a licence (an SPDX id)',
      'Font "p.b" needs a copyright line',
      `Font "p.c" has a file that is not a .woff2 path inside the plugin's folder`,
      `Font "p.d" has a file that is not a .woff2 path inside the plugin's folder`,
      `Font "p.e" has a file that is not a .woff2 path inside the plugin's folder`,
      'Font "p.f" has a file with an unknown field "style" (only upright faces are accepted)',
      'Font "p.g" has a file whose weight is not 100–900 or a [min, max] range',
      'Font "p.h" needs at least one file',
      'Font "fonts-tessera.inter" must have an id prefixed by "p."'
    ])
  })
})

describe('usedContributedFonts', () => {
  const resolved = (id: string) => ({ ...inter({ id }), pluginId: 'fonts-tessera', files: [] })

  it('lists the contributed fonts some role shows, once each, and nothing by default', () => {
    expect(usedContributedFonts()).toEqual([])
    const settings = {
      ...DEFAULT_FONT_SETTINGS,
      roles: {
        body: { font: { kind: 'contributed' as const, id: 'fonts-tessera.inter' } },
        title: { font: { kind: 'contributed' as const, id: 'fonts-tessera.inter' } },
        code: { font: { kind: 'contributed' as const, id: 'fonts-tessera.mono' } },
        // Not contributed now: nothing to wait for.
        heading: { font: { kind: 'contributed' as const, id: 'gone.font' } }
      }
    }
    const fonts = [resolved('fonts-tessera.inter'), resolved('fonts-tessera.mono'), resolved('fonts-tessera.atkinson')]
    expect(usedContributedFonts(snapshot({ settings, fonts }))).toEqual(['fonts-tessera.inter', 'fonts-tessera.mono'])
  })

  it("includes a plugin role's default font", () => {
    const role = axis({ defaults: { font: { kind: 'contributed', id: 'fonts-tessera.inter' }, size: 1, weight: 400 } })
    expect(usedContributedFonts(snapshot({ roles: [role], fonts: [resolved('fonts-tessera.inter')] }))).toEqual([
      'fonts-tessera.inter'
    ])
  })
})

describe('roleStyles', () => {
  it("keeps the shell's look by default: 13 px text in the system font", () => {
    const { baseSize, roles } = roleStyles()
    expect(baseSize).toBe(13)
    expect(roles.body).toEqual({ fontFamily: FONT_STACK, fontSize: '13px', fontWeight: 400, lineHeight: 1.43 })
    expect(roles.title).toMatchObject({ fontSize: '18.59px', fontWeight: 500 })
    expect(roles.caption.fontSize).toBe('11.14px')
    expect(roles.control).toMatchObject({ fontSize: '13px', fontWeight: 500 })
    expect(roles.register.fontVariantNumeric).toBe('tabular-nums')
    expect(roles.figures.fontVariantNumeric).toBe('tabular-nums')
    expect(roles.code).toMatchObject({ fontFamily: MONO_STACK, fontSize: '12px' })
    expect(roleStyles(snapshot())).toEqual(roleStyles())
  })

  it('scales every role together from the one base size', () => {
    const normal = roleStyles(snapshot()).roles
    const doubled = roleStyles(snapshot({ settings: { ...DEFAULT_FONT_SETTINGS, baseSize: 26 } })).roles
    for (const id of SHELL_FONT_ROLE_IDS) {
      expect(parseFloat(doubled[id].fontSize)).toBeCloseTo(parseFloat(normal[id].fontSize) * 2, 1)
    }
  })

  it('follows the system text scale only while the user lets it', () => {
    expect(roleStyles(snapshot({ textScale: 1.5 })).baseSize).toBe(19.5)
    const fixed = { ...DEFAULT_FONT_SETTINGS, followSystemTextSize: false }
    expect(roleStyles(snapshot({ textScale: 1.5, settings: fixed })).baseSize).toBe(13)
  })

  it("lays the user's changes over a role's defaults", () => {
    const { roles } = roleStyles(
      snapshot({
        settings: { ...DEFAULT_FONT_SETTINGS, roles: { register: { size: 1.2, weight: 500 } } }
      })
    )
    expect(roles.register).toMatchObject({ fontSize: '15.6px', fontWeight: 500, fontVariantNumeric: 'tabular-nums' })
    expect(roles.body.fontSize).toBe('13px')
  })

  it('names a contributed font by its id, an installed one by its family, and always ends in the system stack', () => {
    const settings = {
      ...DEFAULT_FONT_SETTINGS,
      roles: {
        body: { font: { kind: 'contributed' as const, id: 'fonts-tessera.inter' } },
        title: { font: { kind: 'installed' as const, family: 'Georgia' } },
        code: { font: { kind: 'installed' as const, family: 'Fira Code' } },
        // Not contributed (its plugin was removed): the system font, and the choice is kept.
        heading: { font: { kind: 'contributed' as const, id: 'gone.font' } }
      }
    }
    const { roles } = roleStyles(snapshot({ settings, fonts: [inter()] }))
    expect(roles.body.fontFamily).toBe(`"fonts-tessera.inter", ${FONT_STACK}`)
    expect(roles.title.fontFamily).toBe(`"Georgia", ${FONT_STACK}`)
    expect(roles.code.fontFamily).toBe(`"Fira Code", ${MONO_STACK}`)
    expect(roles.heading.fontFamily).toBe(FONT_STACK)
  })

  it("includes a plugin's roles, and keeps the shell's even when the snapshot has none", () => {
    const { roles } = roleStyles(snapshot({ roles: [axis()] }))
    expect(roles['charts.axis']).toMatchObject({ fontSize: '11.05px', lineHeight: 1.2 })
    expect(Object.keys(roles)).toEqual([...SHELL_FONT_ROLE_IDS, 'charts.axis'])
  })
})
