// shared/fonts/roleStyles.ts — from the user's settings and the contributed roles and fonts to one CSS style per role.
import type { FontChoice, FontRoleDescriptor, FontsSnapshot } from '@tessera/types'
import { DEFAULT_FONT_SETTINGS, SHELL_FONT_ROLES } from './roles'

/** The operating system's own UI font. */
export const FONT_STACK = 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

/** The operating system's own monospace font. */
export const MONO_STACK =
  'ui-monospace, "Cascadia Mono", "Segoe UI Mono", "DejaVu Sans Mono", "Liberation Mono", Menlo, Consolas, monospace'

/** One role, ready to be an MUI typography variant. (A type, not an interface, so it fits MUI's style types.) */
export type RoleStyle = {
  fontFamily: string
  /** Pixels, as CSS: `13px`. */
  fontSize: string
  fontWeight: number
  lineHeight: number
  fontVariantNumeric?: 'tabular-nums'
}

export interface RoleStyles {
  /** The base size in pixels, after the system text scale. */
  baseSize: number
  /** Every role, keyed by id: the shell's, always, and any a plugin contributed. */
  roles: Record<string, RoleStyle>
}

const round = (px: number) => Math.round(px * 100) / 100

const quoted = (family: string) => `"${family.replace(/["\\]/g, '')}"`

/** The CSS `font-family` for a choice. The system stack is always appended, so a missing font falls back quietly. */
export function fontFamilyFor(choice: FontChoice, monospace: boolean, fonts: readonly { id: string }[]): string {
  const stack = monospace ? MONO_STACK : FONT_STACK
  switch (choice.kind) {
    case 'contributed':
      // Declared under its id (`@font-face`), so a different copy installed on the system is never picked up.
      return fonts.some(f => f.id === choice.id) ? `${quoted(choice.id)}, ${stack}` : stack
    case 'installed':
      return `${quoted(choice.family)}, ${stack}`
    default:
      return stack
  }
}

/** Every role's descriptor: the shell's always, then the snapshot's (which may add a plugin's or replace none). */
export function fontRoleDescriptors(snapshot?: FontsSnapshot): FontRoleDescriptor[] {
  const descriptors = new Map<string, FontRoleDescriptor>()
  for (const role of [...SHELL_FONT_ROLES, ...(snapshot?.roles ?? [])]) descriptors.set(role.id, role)
  return [...descriptors.values()]
}

/** The font each role shows: the user's choice for it, else the role's default. */
const fontOf = (role: FontRoleDescriptor, snapshot?: FontsSnapshot): FontChoice =>
  snapshot?.settings.roles[role.id]?.font ?? role.defaults.font

/**
 * The contributed fonts some role shows, by id: what a window waits for before it is shown. A font nobody uses
 * is declared but never fetched.
 */
export function usedContributedFonts(snapshot?: FontsSnapshot): string[] {
  const available = new Set((snapshot?.fonts ?? []).map(f => f.id))
  const used = new Set<string>()
  for (const role of fontRoleDescriptors(snapshot)) {
    const font = fontOf(role, snapshot)
    if (font.kind === 'contributed' && available.has(font.id)) used.add(font.id)
  }
  return [...used]
}

/**
 * Resolves every role: the user's setting for it over the role's own defaults, sized from the base. The shell's
 * roles are always present, from `SHELL_FONT_ROLES`, so the theme's aliases (`body2` → `body`, …) never dangle,
 * even without a snapshot or before the shell's contributions arrive.
 */
export function roleStyles(snapshot?: FontsSnapshot): RoleStyles {
  const settings = snapshot?.settings ?? DEFAULT_FONT_SETTINGS
  const fonts = snapshot?.fonts ?? []
  const scale = settings.followSystemTextSize ? (snapshot?.textScale ?? 1) : 1
  const baseSize = round(settings.baseSize * scale)

  const roles: Record<string, RoleStyle> = {}
  for (const role of fontRoleDescriptors(snapshot)) {
    const chosen = settings.roles[role.id] ?? {}
    const font = fontOf(role, snapshot)
    const size = chosen.size ?? role.defaults.size
    const weight = chosen.weight ?? role.defaults.weight
    roles[role.id] = {
      fontFamily: fontFamilyFor(font, role.features?.monospace === true, fonts),
      fontSize: `${round(baseSize * size)}px`,
      fontWeight: weight,
      lineHeight: role.lineHeight,
      ...(role.features?.tabularFigures && { fontVariantNumeric: 'tabular-nums' as const })
    }
  }
  return { baseSize, roles }
}
