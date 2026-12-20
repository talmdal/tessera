// shell/renderer/options/fontChoices.ts — the Fonts page's arithmetic: what a role can be set to, and how a change
// to one is stored. Kept apart from the page so it can be tested without rendering it.
import type { FontChoice, FontRoleDescriptor, FontRoleSetting, FontSettings, ResolvedFont } from '@tessera/types'
import { FONT_LIMITS, isFontSize } from '../../../shared/fonts/roles'

/** Every weight a role can have, 100 to 900. */
export const ALL_WEIGHTS: readonly number[] = [100, 200, 300, 400, 500, 600, 700, 800, 900]

/** The usual names of the weights, for the weight menu: "400 · Regular". */
export const WEIGHT_NAMES: Readonly<Record<number, string>> = {
  100: 'Thin',
  200: 'Extra light',
  300: 'Light',
  400: 'Regular',
  500: 'Medium',
  600: 'Semibold',
  700: 'Bold',
  800: 'Extra bold',
  900: 'Black'
}

/** The weights a contributed font's files cover: each static file's, and every step a variable file spans. */
export function weightsOf(font: Pick<ResolvedFont, 'files'>): number[] {
  const weights = new Set<number>()
  for (const { weight } of font.files) {
    if (typeof weight === 'number') weights.add(weight)
    else for (const w of ALL_WEIGHTS) if (w >= weight[0] && w <= weight[1]) weights.add(w)
  }
  return [...weights].sort((a, b) => a - b)
}

/** The weight a font's style name stands for ("Semibold Italic" → 600), if it names one. */
export function weightFromStyle(style: string): number | undefined {
  const name = style.toLowerCase().replace(/[\s_-]/g, '')
  const known: [RegExp, number][] = [
    [/thin|hairline/, 100],
    [/(extra|ultra)light/, 200],
    [/light/, 300],
    [/(semi|demi)bold/, 600],
    [/(extra|ultra)bold/, 800],
    [/bold/, 700],
    [/black|heavy/, 900],
    [/medium/, 500],
    [/regular|normal|book|roman|italic|oblique|^$/, 400]
  ]
  return known.find(([pattern]) => pattern.test(name))?.[1]
}

/** A font the system has installed, as `queryLocalFonts()` reports each of its faces. */
export interface LocalFace {
  family: string
  style: string
}

export interface InstalledFamily {
  family: string
  /** The weights its faces have, as far as their style names tell. */
  weights: number[]
}

/** The installed families, once each, sorted, with the weights their faces have. */
export function installedFamilies(faces: readonly LocalFace[]): InstalledFamily[] {
  const families = new Map<string, Set<number>>()
  for (const { family, style } of faces) {
    if (!family) continue
    const weights = families.get(family) ?? new Set<number>()
    const weight = weightFromStyle(style)
    if (weight !== undefined) weights.add(weight)
    families.set(family, weights)
  }
  return [...families]
    .map(([family, weights]) => ({ family, weights: [...weights].sort((a, b) => a - b) }))
    .sort((a, b) => a.family.localeCompare(b.family))
}

export const sameChoice = (a: FontChoice, b: FontChoice): boolean =>
  a.kind === b.kind &&
  (a.kind !== 'contributed' || a.id === (b as typeof a).id) &&
  (a.kind !== 'installed' || a.family === (b as typeof a).family)

/** A ratio close enough to another that the user would not see the difference. */
const sameSize = (a: number, b: number) => Math.abs(a - b) < 0.0005

/**
 * The settings with one role changed. Only what differs from the role's defaults is kept, and a role left with
 * nothing of its own is dropped, so the stored option says only what the user changed — and a role whose default
 * changes in a later version follows it.
 */
export function withRoleSetting(
  settings: FontSettings,
  role: FontRoleDescriptor,
  change: FontRoleSetting
): FontSettings {
  const next = { ...settings.roles[role.id], ...change }
  const kept: FontRoleSetting = {
    ...(next.font && !sameChoice(next.font, role.defaults.font) && { font: next.font }),
    ...(next.size !== undefined && !sameSize(next.size, role.defaults.size) && { size: next.size }),
    ...(next.weight !== undefined && next.weight !== role.defaults.weight && { weight: next.weight })
  }
  const roles = { ...settings.roles }
  if (Object.keys(kept).length > 0) roles[role.id] = kept
  else delete roles[role.id]
  return { ...settings, roles }
}

/** A size in pixels, as the page shows it: to a tenth. */
export const shownPixels = (px: number) => Math.round(px * 10) / 10

/**
 * The ratio to store for a size the user typed in pixels, against the base the window uses now, or undefined if
 * it is out of bounds. Roles are stored relative to the base, so the text size moves them all.
 */
export function ratioFor(px: number, base: number): number | undefined {
  if (!Number.isFinite(px) || px <= 0 || base <= 0) return undefined
  const ratio = Math.round((px / base) * 1000) / 1000
  return isFontSize(ratio) ? ratio : undefined
}

/** The sizes in pixels a role can have against a base: what the ratio bounds come to. */
export const pixelBounds = (base: number) => ({
  min: shownPixels(base * FONT_LIMITS.size.min),
  max: shownPixels(base * FONT_LIMITS.size.max)
})

/** A number the user typed, or undefined for anything else ("", "12px", "1e"). */
export function parseNumber(text: string): number | undefined {
  const trimmed = text.trim()
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(trimmed)) return undefined
  return Number(trimmed)
}
