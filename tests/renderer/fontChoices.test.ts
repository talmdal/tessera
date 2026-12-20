// The Fonts page's arithmetic: what a role can be set to, and how a change to one is stored.
import { describe, expect, it } from 'vitest'
import { SHELL_FONT_ROLES } from '../../shared/fonts/roles'
import {
  installedFamilies,
  parseNumber,
  ratioFor,
  weightFromStyle,
  weightsOf,
  withRoleSetting
} from '../../shell/renderer/options/fontChoices'

const role = (id: string) => SHELL_FONT_ROLES.find(r => r.id === id)!
const empty = { baseSize: 13, followSystemTextSize: true, roles: {} }

describe('the weights a font has', () => {
  it('a variable file covers every step in its range; a static file only its own', () => {
    expect(weightsOf({ files: [{ path: 'a.woff2', weight: [200, 900], url: '' }] })).toEqual([
      200, 300, 400, 500, 600, 700, 800, 900
    ])
    expect(
      weightsOf({
        files: [
          { path: 'b.woff2', weight: 700, url: '' },
          { path: 'r.woff2', weight: 400, url: '' }
        ]
      })
    ).toEqual([400, 700])
  })

  it.each([
    ['Regular', 400],
    ['Italic', 400],
    ['Thin', 100],
    ['ExtraLight', 200],
    ['Ultra Light', 200],
    ['Light Italic', 300],
    ['Medium', 500],
    ['SemiBold', 600],
    ['Demi Bold', 600],
    ['Bold', 700],
    ['Extra Bold', 800],
    ['Black', 900],
    ['Heavy', 900]
  ])('reads "%s" as %i', (style, weight) => {
    expect(weightFromStyle(style)).toBe(weight)
  })

  it('reads nothing from a style name that names no weight', () => {
    expect(weightFromStyle('Condensed')).toBeUndefined()
  })

  it('lists each installed family once, sorted, with the weights its faces have', () => {
    expect(
      installedFamilies([
        { family: 'Noto Sans', style: 'Bold' },
        { family: 'DejaVu Serif', style: 'Book' },
        { family: 'Noto Sans', style: 'Regular' },
        { family: 'Noto Sans', style: 'Bold Italic' },
        { family: '', style: 'Regular' }
      ])
    ).toEqual([
      { family: 'DejaVu Serif', weights: [400] },
      { family: 'Noto Sans', weights: [400, 700] }
    ])
  })
})

describe('storing a change to a role', () => {
  it('keeps only what differs from the role’s defaults', () => {
    const next = withRoleSetting(empty, role('body'), { weight: 500, size: 1 })
    expect(next.roles).toEqual({ body: { weight: 500 } })
  })

  it('drops a role that is back to its defaults, so it follows them if they change', () => {
    const changed = withRoleSetting(empty, role('code'), { font: { kind: 'installed', family: 'Fira Code' } })
    expect(changed.roles).toEqual({ code: { font: { kind: 'installed', family: 'Fira Code' } } })

    expect(withRoleSetting(changed, role('code'), { font: { kind: 'system' } }).roles).toEqual({})
  })

  it('leaves the other roles and the text size as they were', () => {
    const settings = { baseSize: 15, followSystemTextSize: false, roles: { title: { weight: 700 } } }
    expect(withRoleSetting(settings, role('body'), { size: 1.2 })).toEqual({
      baseSize: 15,
      followSystemTextSize: false,
      roles: { title: { weight: 700 }, body: { size: 1.2 } }
    })
  })
})

describe('sizes in pixels', () => {
  it('stores a size as a ratio of the base the window shows', () => {
    expect(ratioFor(26, 13)).toBe(2)
    expect(ratioFor(14, 13)).toBe(1.077)
  })

  it('refuses a size the ratio bounds do not allow', () => {
    expect(ratioFor(2, 13)).toBeUndefined()
    expect(ratioFor(40, 13)).toBeUndefined()
    expect(ratioFor(0, 13)).toBeUndefined()
  })

  it.each([
    ['13', 13],
    ['13.5', 13.5],
    [' 9 ', 9],
    ['.5', 0.5],
    ['', undefined],
    ['12px', undefined],
    ['1e1', undefined],
    ['-3', undefined]
  ])('reads "%s" as %s', (text, number) => {
    expect(parseNumber(text)).toBe(number)
  })
})
