// shared/fonts/resolveFonts.ts — validates `shell.fontRoles` and `shell.fonts` contributions.
import type { FontDescriptor, FontFile, FontRoleDescriptor, ResolvedFont } from '@tessera/types'
import { SHELL_CONTRIBUTOR_ID } from '../plugins/manifest'
import { FONT_LIMITS, fontChoiceProblem, isFontSize, isFontWeight, isLineHeight } from './roles'

export interface Contribution {
  contributor: string
  impl: unknown
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0

const unknownField = (value: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(value).find(key => !allowed.includes(key))

/** A plain id is the shell's; anything else must be prefixed with its contributor's id. */
function idProblem(kind: string, id: unknown, contributor: string, plainForShell: boolean): string | undefined {
  if (typeof id !== 'string' || id.length === 0) return `${kind} contribution is missing an id`
  if (plainForShell && contributor === SHELL_CONTRIBUTOR_ID) {
    return /^[a-z][a-z0-9-]*$/.test(id) ? undefined : `${kind} "${id}" from the shell must have a plain id`
  }
  if (!id.startsWith(`${contributor}.`) || id.length === contributor.length + 1)
    return `${kind} "${id}" must have an id prefixed by "${contributor}."`
  return undefined
}

function roleProblem(raw: unknown, contributor: string): string | undefined {
  if (!isObject(raw)) return 'Font role contribution is not an object'
  const idIssue = idProblem('Font role', raw.id, contributor, true)
  if (idIssue) return idIssue
  const id = raw.id as string
  const it = `Font role "${id}"`

  if (!isText(raw.label)) return `${it} is missing a label`
  if (!isText(raw.description)) return `${it} is missing a description`
  if (raw.order !== undefined && !(typeof raw.order === 'number' && Number.isFinite(raw.order)))
    return `${it} has an order that is not a number`

  const { defaults } = raw
  if (!isObject(defaults)) return `${it} is missing its defaults`
  const extra = unknownField(defaults, ['font', 'size', 'weight'])
  if (extra) return `${it} has an unknown default "${extra}"`
  const fontIssue = fontChoiceProblem(defaults.font)
  if (fontIssue) return `${it}'s default font ${fontIssue}`
  if (!isFontSize(defaults.size))
    return `${it}'s default size must be ${FONT_LIMITS.size.min}–${FONT_LIMITS.size.max} times the text size`
  if (!isFontWeight(defaults.weight)) return `${it}'s default weight must be 100–900, in steps of 100`

  if (!isLineHeight(raw.lineHeight))
    return `${it}'s line height must be ${FONT_LIMITS.lineHeight.min}–${FONT_LIMITS.lineHeight.max}`

  if (raw.features !== undefined) {
    if (!isObject(raw.features)) return `${it} has features that are not an object`
    const feature = unknownField(raw.features, ['tabularFigures', 'monospace'])
    if (feature) return `${it} has an unknown feature "${feature}"`
    for (const [name, on] of Object.entries(raw.features)) {
      if (typeof on !== 'boolean') return `${it} has a feature "${name}" that is not true or false`
    }
  }

  const field = unknownField(raw, ['id', 'label', 'description', 'order', 'defaults', 'lineHeight', 'features'])
  return field ? `${it} has an unknown field "${field}"` : undefined
}

const isFileWeight = (value: unknown): value is FontFile['weight'] =>
  Array.isArray(value)
    ? value.length === 2 && value.every(isFontWeightValue) && value[0] <= value[1]
    : isFontWeightValue(value)

/** A file may cover any whole weight in range (a static file can be 350); a role's own weight is in steps of 100. */
function isFontWeightValue(value: unknown): value is number {
  const { min, max } = FONT_LIMITS.weight
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

/** A relative `.woff2` path that stays inside the plugin's folder. */
function isFontPath(value: unknown): value is string {
  if (typeof value !== 'string' || !value.toLowerCase().endsWith('.woff2')) return false
  if (value.startsWith('/') || value.includes('\\') || value.includes(':')) return false
  return value.split('/').every(segment => segment.length > 0 && segment !== '.' && segment !== '..')
}

/** An SPDX licence id, or a `LicenseRef-` of the plugin's own. Expressions (`A OR B`) are not accepted. */
const SPDX_ID = /^[A-Za-z0-9][A-Za-z0-9.+-]*$/

function fontProblem(raw: unknown, contributor: string): string | undefined {
  if (!isObject(raw)) return 'Font contribution is not an object'
  const idIssue = idProblem('Font', raw.id, contributor, false)
  if (idIssue) return idIssue
  const it = `Font "${raw.id as string}"`

  if (!isText(raw.family)) return `${it} is missing a family name`
  if (/["\\;{}<>\n\r]/.test(raw.family)) return `${it} has a family name with characters a font name can't have`

  if (!Array.isArray(raw.files) || raw.files.length === 0) return `${it} needs at least one file`
  for (const file of raw.files) {
    if (!isObject(file)) return `${it} has a file that is not an object`
    if (!isFontPath(file.path)) return `${it} has a file that is not a .woff2 path inside the plugin's folder`
    if (!isFileWeight(file.weight)) return `${it} has a file whose weight is not 100–900 or a [min, max] range`
    const extra = unknownField(file, ['path', 'weight'])
    if (extra) return `${it} has a file with an unknown field "${extra}" (only upright faces are accepted)`
  }

  if (raw.monospace !== undefined && typeof raw.monospace !== 'boolean')
    return `${it} has a monospace flag that is not true or false`
  if (typeof raw.license !== 'string' || !SPDX_ID.test(raw.license)) return `${it} needs a licence (an SPDX id)`
  if (!isText(raw.copyright)) return `${it} needs a copyright line`

  const field = unknownField(raw, ['id', 'family', 'files', 'monospace', 'license', 'copyright'])
  return field ? `${it} has an unknown field "${field}"` : undefined
}

/** Keeps the valid contributions, in order; the first of two with the same id wins. */
function resolve<T extends { id: string }>(
  contributions: readonly Contribution[],
  problem: (raw: unknown, contributor: string) => string | undefined,
  kind: string
): { items: T[]; diagnostics: string[] } {
  const items: T[] = []
  const diagnostics: string[] = []
  const seen = new Set<string>()
  for (const { contributor, impl } of contributions) {
    const issue = problem(impl, contributor)
    if (issue) {
      diagnostics.push(issue)
      continue
    }
    // A copy, so the registry never holds a reference into a plugin's object.
    const item = JSON.parse(JSON.stringify(impl)) as T
    if (seen.has(item.id)) {
      diagnostics.push(`Duplicate ${kind} id "${item.id}" ignored`)
      continue
    }
    seen.add(item.id)
    items.push(item)
  }
  return { items, diagnostics }
}

/** Validates `shell.fontRoles` contributions. The shell's come first, each contributor's in its own `order`. */
export function resolveFontRoles(contributions: readonly Contribution[]): {
  roles: FontRoleDescriptor[]
  diagnostics: string[]
} {
  const { items, diagnostics } = resolve<FontRoleDescriptor>(contributions, roleProblem, 'font role')
  const contributorOf = new Map<string, string>()
  for (const { contributor, impl } of contributions) {
    const id = isObject(impl) ? impl.id : undefined
    if (typeof id === 'string' && !contributorOf.has(id)) contributorOf.set(id, contributor)
  }
  const contributors = [...new Set(items.map(r => contributorOf.get(r.id)!))]
  const rank = (role: FontRoleDescriptor) => {
    const contributor = contributorOf.get(role.id)!
    return contributor === SHELL_CONTRIBUTOR_ID ? -1 : contributors.indexOf(contributor)
  }
  const position = new Map(items.map((role, index) => [role.id, index]))
  const roles = [...items].sort(
    (a, b) =>
      rank(a) - rank(b) || (a.order ?? Infinity) - (b.order ?? Infinity) || position.get(a.id)! - position.get(b.id)!
  )
  return { roles, diagnostics }
}

/**
 * Validates `shell.fonts` contributions, and gives each file the URL it is served from. `fileUrl` maps a plugin
 * and a path inside its renderer folder to a URL (`tessera-plugin://<pluginId>/<path>` in the shell).
 */
export function resolveFontFaces(
  contributions: readonly Contribution[],
  fileUrl: (pluginId: string, path: string) => string
): {
  fonts: ResolvedFont[]
  diagnostics: string[]
} {
  const { items, diagnostics } = resolve<FontDescriptor>(contributions, fontProblem, 'font')
  const contributorOf = new Map<string, string>()
  for (const { contributor, impl } of contributions) {
    const id = isObject(impl) ? impl.id : undefined
    if (typeof id === 'string' && !contributorOf.has(id)) contributorOf.set(id, contributor)
  }
  const fonts = items.map(font => {
    const pluginId = contributorOf.get(font.id)!
    return { ...font, pluginId, files: font.files.map(file => ({ ...file, url: fileUrl(pluginId, file.path) })) }
  })
  return { fonts, diagnostics }
}
