// shared/licenses/list.ts — the licence list: Tessera's own licence as written, then every licence of what it
// ships, once, with what is under it.
import { channelFor, type LicenseDeclarations } from '@tessera/types'
import { SHELL_CONTRIBUTOR_ID } from '../plugins/manifest'
import { splitCopyright } from './declarations'

export const LICENSES_LIST = channelFor(SHELL_CONTRIBUTOR_ID, 'licenses.list')
export const LICENSES_DIALOG = 'shell.licenses'
export const LICENSES_DIALOG_MODULE = './Licenses'
export const LICENSES_COMMANDS = { show: 'shell.licenses.show' } as const

export type LicenseItemKind = 'plugin' | 'font' | 'library'

/** One thing under a licence: a plugin, a font or a library. */
export interface LicenseItem {
  name: string
  kind: LicenseItemKind
  version?: string
  copyright?: string
  url?: string
  /** The plugin that ships it, for a font or a plugin's library. */
  from?: string
}

/** A licence, its text once, and everything under it. */
export interface LicenseGroup {
  /** The SPDX id; undefined for plugins that declare no licence. */
  license?: string
  /** The licence's terms, without the copyright lines (they are on the items). Undefined if no one ships the text. */
  text?: string
  items: LicenseItem[]
}

/** Tessera's own licence: not a licence it refers to, but the one it is under, as written. */
export interface ApplicationLicense {
  name: string
  version?: string
  license?: string
  copyright?: string
  /** The licence file whole, copyright and all. */
  text?: string
}

export interface LicenseList {
  application?: ApplicationLicense
  groups: LicenseGroup[]
}

/** Who declares licences: the shell, for Tessera, or a plugin. */
export interface LicenseSource {
  name: string
  version?: string
  kind: 'application' | 'plugin'
  /**
   * A plugin bundled with Tessera is part of Tessera, and under its licence: it is not listed as an item of its
   * own, but what it declares (its texts and notices) is.
   */
  bundled: boolean
  declarations: LicenseDeclarations
  /** A declared text's contents, or undefined if it cannot be read. */
  readText(file: string): string | undefined
}

/** A font in use, with the licence its descriptor names. */
export interface LicensedFont {
  family: string
  license: string
  copyright: string
  /** The plugin that contributed it, by name. */
  from: string
}

const KIND_ORDER: readonly LicenseItemKind[] = ['plugin', 'font', 'library']

const sameItem = (a: LicenseItem, b: LicenseItem) =>
  a.kind === b.kind && a.name === b.name && a.version === b.version && a.from === b.from

const optional = <K extends string, V>(key: K, value: V | undefined) =>
  (value === undefined ? {} : { [key]: value }) as Partial<Record<K, V>>

/**
 * Tessera's licence on its own, and everything else grouped by licence. Each group's text is the first declared
 * one, in the order of the sources (the shell first), with its copyright lines taken off: copies of a licence
 * differ only in those, and each item shows its own. Groups are by id, with plugins that declare none last.
 */
export function assembleLicenses(sources: readonly LicenseSource[], fonts: readonly LicensedFont[]): LicenseList {
  const groups = new Map<string | undefined, LicenseItem[]>()
  const add = (license: string | undefined, item: LicenseItem) => {
    const items = groups.get(license) ?? []
    if (!items.some(existing => sameItem(existing, item))) items.push(item)
    groups.set(license, items)
  }

  let application: ApplicationLicense | undefined
  for (const source of sources) {
    const { declarations } = source
    if (source.kind === 'application') {
      application ??= {
        name: source.name,
        ...optional('version', source.version),
        ...optional('license', declarations.license),
        ...optional('copyright', declarations.copyright),
        ...optional('text', declarations.licenseFile && source.readText(declarations.licenseFile))
      }
    } else if (!source.bundled) {
      add(declarations.license, {
        name: source.name,
        kind: 'plugin',
        ...optional('version', source.version),
        ...optional('copyright', declarations.copyright)
      })
    }
    for (const notice of declarations.notices ?? []) {
      add(notice.license, {
        name: notice.name,
        kind: 'library',
        ...optional('version', notice.version),
        ...optional('copyright', notice.copyright),
        ...optional('url', notice.url),
        ...optional('from', source.kind === 'plugin' ? source.name : undefined)
      })
    }
  }
  for (const font of fonts) {
    add(font.license, { name: font.family, kind: 'font', copyright: font.copyright, from: font.from })
  }

  /** The first declared text of a licence; failing that, a plugin's own licence file under that id. */
  const textOf = (license: string | undefined) => {
    if (license === undefined) return undefined
    const declared = sources.flatMap(source =>
      (source.declarations.licenses ?? [])
        .filter(text => text.id === license)
        .map(text => () => source.readText(text.file))
    )
    const own = sources
      .filter(source => source.kind === 'plugin' && source.declarations.license === license)
      .flatMap(source =>
        source.declarations.licenseFile ? [() => source.readText(source.declarations.licenseFile!)] : []
      )
    for (const read of [...declared, ...own]) {
      const text = read()
      if (text !== undefined) return splitCopyright(text).body
    }
    return undefined
  }

  return {
    ...optional('application', application),
    groups: [...groups]
      .sort(([a], [b]) => (a === undefined ? 1 : b === undefined ? -1 : a.localeCompare(b)))
      .map(([license, items]) => ({
        ...optional('license', license),
        ...optional('text', textOf(license)),
        items: items.sort(
          (a, b) =>
            KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
            a.name.localeCompare(b.name) ||
            (a.version ?? '').localeCompare(b.version ?? '')
        )
      }))
  }
}
