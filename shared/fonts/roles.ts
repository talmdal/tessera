// shared/fonts/roles.ts — the shell's font roles, the limits on every role, and the user's settings.
// See docs/font-roles-design.md.
import type { FontChoice, FontRoleDescriptor, FontSettings } from '@tessera/types'

/** What the shell's roles are called. Each becomes an MUI typography variant. */
export const SHELL_FONT_ROLE_IDS = [
  'title',
  'heading',
  'body',
  'caption',
  'small',
  'label',
  'control',
  'menu',
  'register',
  'figures',
  'code'
] as const
export type ShellFontRole = (typeof SHELL_FONT_ROLE_IDS)[number]

/** The bounds every role and the base size must respect. */
export const FONT_LIMITS = {
  baseSize: { min: 9, max: 24 },
  /** A role's size, as a multiple of the base size. */
  size: { min: 0.5, max: 2.5 },
  weight: { min: 100, max: 900, step: 100 },
  lineHeight: { min: 0.8, max: 3 }
} as const

/** Today's body size: MUI's `body2` at the shell's 13 px. */
export const DEFAULT_BASE_SIZE = 13

const SYSTEM: FontChoice = { kind: 'system' }

const role = (
  id: ShellFontRole,
  label: string,
  description: string,
  size: number,
  weight: number,
  lineHeight: number,
  features?: FontRoleDescriptor['features']
): FontRoleDescriptor => ({
  id,
  label,
  description,
  order: SHELL_FONT_ROLE_IDS.indexOf(id),
  defaults: { font: SYSTEM, size, weight },
  lineHeight,
  ...(features && { features })
})

/**
 * The shell's roles, contributed to `shell.fontRoles` like any plugin's. The defaults stay close to the shell's
 * look before font roles: 13 px text, MUI's `h6` for titles, `caption` and `button` as they were.
 */
export const SHELL_FONT_ROLES: readonly FontRoleDescriptor[] = [
  role('title', 'Title', "A view's or dialog's title", 1.43, 500, 1.6),
  role('heading', 'Heading', 'A section heading inside a view, dialog or options page', 1, 600, 1.57),
  role('body', 'Body', 'Ordinary text: paragraphs, list items, tree rows, what is typed into a field', 1, 400, 1.43),
  role('caption', 'Caption', 'Secondary text: hints, help text, metadata', 0.857, 400, 1.66),
  role('small', 'Small', 'The smallest text: chips, badges, footnotes', 0.77, 400, 1.5),
  role('label', 'Label', 'Table column headers and the headings of groups of fields', 1, 500, 1.43),
  role('control', 'Control', 'Text on buttons, tabs and toggles', 1, 500, 1.75),
  role('menu', 'Menu', 'The menu bar, menus and context menus', 1, 400, 1.5),
  role('register', 'Register', 'Rows of a register and other data tables', 1, 400, 1.43, { tabularFigures: true }),
  role('figures', 'Figures', 'Amounts and balances, wherever they appear', 1, 400, 1.43, { tabularFigures: true }),
  role('code', 'Code', 'Logs, problem details, raw file contents', 0.923, 400, 1.5, { monospace: true })
]

export const DEFAULT_FONT_SETTINGS: FontSettings = {
  baseSize: DEFAULT_BASE_SIZE,
  followSystemTextSize: true,
  roles: {}
}

// ---- Validation shared by the settings and the role contributions ----

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const within = (value: unknown, { min, max }: { min: number; max: number }): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max

/** Characters that would let a family name escape its quotes in a CSS `font-family` list. */
const UNSAFE_FAMILY = /["\\;{}<>\n\r]/

export const isFontSize = (value: unknown): value is number => within(value, FONT_LIMITS.size)

export const isFontWeight = (value: unknown): value is number =>
  within(value, FONT_LIMITS.weight) && Number.isInteger(value) && value % FONT_LIMITS.weight.step === 0

export const isLineHeight = (value: unknown): value is number => within(value, FONT_LIMITS.lineHeight)

/** What is wrong with a font choice, or undefined when it is fine. It is never checked for existence. */
export function fontChoiceProblem(value: unknown): string | undefined {
  if (!isObject(value)) return 'is not an object'
  const keys = Object.keys(value)
  switch (value.kind) {
    case 'system':
      return keys.length === 1 ? undefined : 'has unknown fields'
    case 'contributed':
      if (typeof value.id !== 'string' || value.id.length === 0) return 'needs a font id'
      return keys.length === 2 ? undefined : 'has unknown fields'
    case 'installed':
      if (typeof value.family !== 'string' || value.family.trim().length === 0) return 'needs a family name'
      if (UNSAFE_FAMILY.test(value.family)) return `has a family name with characters a font name can't have`
      return keys.length === 2 ? undefined : 'has unknown fields'
    default:
      return `has an unknown kind "${String(value.kind)}"; use system, contributed or installed`
  }
}

/**
 * What is wrong with the user's font settings. Shape and bounds only: a role, contributed font or installed
 * family that isn't there now is accepted, because the options are read before any plugin contributes and before
 * anything lists the fonts, and something missing must not wedge the setting.
 */
export function fontSettingsProblems(value: unknown): string[] {
  if (!isObject(value)) return ['The font settings must be an object']

  const problems: string[] = []
  const { min, max } = FONT_LIMITS.baseSize
  if (!within(value.baseSize, FONT_LIMITS.baseSize)) problems.push(`The text size must be ${min}–${max} px`)
  if (typeof value.followSystemTextSize !== 'boolean')
    problems.push('Following the system text size must be true or false')

  if (!isObject(value.roles)) {
    problems.push('The font roles must be an object')
    return problems
  }
  for (const [id, setting] of Object.entries(value.roles)) {
    if (!isObject(setting)) {
      problems.push(`The font role "${id}" must be an object`)
      continue
    }
    for (const key of Object.keys(setting)) {
      if (!['font', 'size', 'weight'].includes(key))
        problems.push(`The font role "${id}" has an unknown field "${key}"`)
    }
    if (setting.font !== undefined) {
      const problem = fontChoiceProblem(setting.font)
      if (problem) problems.push(`The font of role "${id}" ${problem}`)
    }
    if (setting.size !== undefined && !isFontSize(setting.size))
      problems.push(
        `The size of role "${id}" must be ${FONT_LIMITS.size.min}–${FONT_LIMITS.size.max} times the text size`
      )
    if (setting.weight !== undefined && !isFontWeight(setting.weight))
      problems.push(`The weight of role "${id}" must be 100–900, in steps of 100`)
  }
  return problems
}
