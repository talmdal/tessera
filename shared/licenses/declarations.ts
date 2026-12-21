// shared/licenses/declarations.ts — checking licence declarations, and splitting a licence's text from its copyright lines.
import type { LicenseDeclarations } from '@tessera/types'

/** An SPDX licence id, or a `LicenseRef-` of the plugin's own. Expressions (`A OR B`) are not accepted. */
export const SPDX_ID = /^[A-Za-z0-9][A-Za-z0-9.+-]*$/

export const isLicenseId = (value: unknown): value is string => typeof value === 'string' && SPDX_ID.test(value)

/** A path inside the plugin's folder: relative, `/`-separated, never climbing out. */
export function isInsidePath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0) return false
  if (value.startsWith('/') || value.includes('\\') || value.includes(':')) return false
  return value.split('/').every(segment => segment.length > 0 && segment !== '.' && segment !== '..')
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const optionalText = (v: unknown) => v === undefined || isText(v)
const unknownField = (value: Record<string, unknown>, known: readonly string[]) =>
  Object.keys(value).find(key => !known.includes(key))

/** What is wrong with a manifest's licence fields, if anything. Fields it doesn't know are ignored, being the manifest's. */
export function licenseDeclarationProblems(raw: Record<string, unknown>): string[] {
  const problems: string[] = []
  if (raw.license !== undefined && !isLicenseId(raw.license)) problems.push('license must be an SPDX id')
  if (!optionalText(raw.copyright)) problems.push('copyright must be text')
  if (raw.licenseFile !== undefined && !isInsidePath(raw.licenseFile))
    problems.push("licenseFile must be a path inside the plugin's folder")

  if (raw.licenses !== undefined) {
    if (!Array.isArray(raw.licenses)) problems.push('licenses must be an array')
    else
      raw.licenses.forEach((text, index) => {
        const it = `licenses[${index}]`
        if (!isObject(text)) return void problems.push(`${it} is not an object`)
        if (!isLicenseId(text.id)) problems.push(`${it}.id must be an SPDX id`)
        if (!isInsidePath(text.file)) problems.push(`${it}.file must be a path inside the plugin's folder`)
        const extra = unknownField(text, ['id', 'file'])
        if (extra) problems.push(`${it} has an unknown field "${extra}"`)
      })
  }

  if (raw.notices !== undefined) {
    if (!Array.isArray(raw.notices)) problems.push('notices must be an array')
    else
      raw.notices.forEach((notice, index) => {
        const it = `notices[${index}]`
        if (!isObject(notice)) return void problems.push(`${it} is not an object`)
        if (!isText(notice.name)) problems.push(`${it} needs a name`)
        if (!isLicenseId(notice.license)) problems.push(`${it}.license must be an SPDX id`)
        for (const key of ['version', 'copyright', 'url'] as const)
          if (!optionalText(notice[key])) problems.push(`${it}.${key} must be text`)
        const extra = unknownField(notice, ['name', 'license', 'version', 'copyright', 'url'])
        if (extra) problems.push(`${it} has an unknown field "${extra}"`)
      })
  }
  return problems
}

/** The licence ids a set of declarations ships the text of. */
export const declaredTexts = (declarations: LicenseDeclarations): string[] =>
  (declarations.licenses ?? []).map(text => text.id)

const COPYRIGHT = /^\s*(-\s*)?(copyright\b|\(c\)|©)/i
/** A heading such as "MIT License" or "The ISC License": one short line naming the licence. */
const isTitle = (line: string) => line.length <= 60 && /licen[cs]e/i.test(line) && !/[.:]$/.test(line)
/** A line of `===` or `---` under a heading. */
const isRule = (line: string) => /^\s*[-=_*]{3,}\s*$/.test(line)

/**
 * A licence file split into its copyright lines and the licence itself. Copies of one licence differ only in
 * their copyright lines, so the list shows the licence once and each item's copyright under it. Copyright lines
 * are taken from the top only, among the title and its underlining, so a "copyright" in the terms is left alone.
 */
export function splitCopyright(text: string): { copyright: string[]; body: string } {
  const paragraphs = text
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)
    .map(paragraph => paragraph.replace(/\s+$/, '').replace(/^\n+/, ''))
    .filter(paragraph => paragraph.trim().length > 0)
  const copyright: string[] = []
  const body: string[] = []
  let top = true
  for (const paragraph of paragraphs) {
    const lines = paragraph.split('\n')
    const heading = lines.every(line => COPYRIGHT.test(line) || isRule(line) || isTitle(line.trim()))
    if (!top || !heading) {
      top = false
      body.push(paragraph)
      continue
    }
    const kept: string[] = []
    lines.forEach((line, index) => {
      if (COPYRIGHT.test(line)) copyright.push(line.trim().replace(/^-\s*/, ''))
      // A rule under a copyright line goes with it; one under a title stays.
      else if (!(isRule(line) && index > 0 && COPYRIGHT.test(lines[index - 1]))) kept.push(line)
    })
    if (kept.length > 0) body.push(kept.join('\n'))
  }
  return { copyright, body: body.join('\n\n') }
}

/** The first copyright line anywhere in a text: for a licence whose copyright is not at the top. */
export function firstCopyrightLine(text: string): string | undefined {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .find(line => /^\s*(-\s*)?copyright\b/i.test(line) && !/copyright (notice|holder)/i.test(line))
    ?.trim()
    .replace(/^-\s*/, '')
}
