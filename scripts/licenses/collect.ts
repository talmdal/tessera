// scripts/licenses/collect.ts — the shell's licence declarations: Tessera's own licence, and a notice for every
// npm package the app ships, with one text per licence. Written to dist/licenses by scripts/collect-licenses.mts,
// in the same shape a plugin's manifest declares (LicenseDeclarations), so the licence list treats both alike.
import fs from 'node:fs'
import path from 'node:path'
import type { LicenseDeclarations, LicenseNotice } from '@tessera/types'
import { firstCopyrightLine, isLicenseId, splitCopyright } from '../../shared/licenses/declarations.ts'

/**
 * Packages npm counts as development-only that the app ships all the same: Electron is the runtime. Its own
 * notices for Chromium (LICENSES.chromium.html) are copied beside the app by electron-builder.
 */
export const SHIPPED_DEV_PACKAGES: readonly string[] = ['electron']

export interface ShippedPackage {
  name: string
  version: string
  /** The folder it is installed in, relative to the root. */
  dir: string
  license?: string
}

export interface CollectedLicenses {
  declarations: LicenseDeclarations
  /** The texts, by the file name the declarations give them. */
  files: Record<string, string>
  packages: ShippedPackage[]
  /** What stops the list being complete. The build fails on any. */
  problems: string[]
}

interface LockEntry {
  version?: string
  license?: string
  dev?: boolean
  devOptional?: boolean
  link?: boolean
}

const readJson = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>

/**
 * The packages the app ships: everything in the lock file that npm installs for production, plus the runtime
 * npm calls development-only. Links are Tessera's own packages (`@tessera/ui`, …), under Tessera's licence.
 */
export function shippedPackages(root: string): ShippedPackage[] {
  const lock = readJson(path.join(root, 'package-lock.json')) as { packages?: Record<string, LockEntry> }
  const packages: ShippedPackage[] = []
  for (const [dir, entry] of Object.entries(lock.packages ?? {})) {
    if (!dir.includes('node_modules/') || entry.link) continue
    const name = dir.slice(dir.lastIndexOf('node_modules/') + 'node_modules/'.length)
    const production = !entry.dev && !entry.devOptional
    const runtime = SHIPPED_DEV_PACKAGES.includes(name) && dir === `node_modules/${name}`
    if (!production && !runtime) continue
    packages.push({
      name,
      version: entry.version ?? '',
      dir,
      ...(entry.license !== undefined && { license: entry.license })
    })
  }
  return packages.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))
}

const LICENSE_FILE = /^(licen[cs]e|copying)([.-].*)?$/i

/** A package's licence file, if it has one: LICENSE, LICENCE.md, COPYING… */
export function licenseFileOf(dir: string): string | undefined {
  if (!fs.existsSync(dir)) return undefined
  const names = fs
    .readdirSync(dir)
    .filter(name => LICENSE_FILE.test(name))
    .sort()
  return names.length > 0 ? path.join(dir, names[0]) : undefined
}

const homepageOf = (manifest: Record<string, unknown>) => {
  if (typeof manifest.homepage === 'string' && /^https?:\/\//.test(manifest.homepage)) return manifest.homepage
  const repository = manifest.repository
  const url = typeof repository === 'string' ? repository : (repository as { url?: unknown } | undefined)?.url
  return typeof url === 'string' && /^(git\+)?https?:\/\//.test(url)
    ? url.replace(/^git\+/, '').replace(/\.git$/, '')
    : undefined
}

/** Where Tessera's own LICENSE is written, beside the texts its packages refer to. */
export const APPLICATION_LICENSE_FILE = 'LICENSE.txt'

/** The text file each licence's text is written to: `MIT.txt`. */
export const textFileFor = (license: string) => `${license}.txt`

export function collectShellLicenses(root: string): CollectedLicenses {
  const problems: string[] = []
  const app = readJson(path.join(root, 'package.json'))
  const license = app.license
  if (!isLicenseId(license)) problems.push('package.json has no "license" (an SPDX id)')

  const appText = fs.existsSync(path.join(root, 'LICENSE')) ? fs.readFileSync(path.join(root, 'LICENSE'), 'utf8') : ''
  if (!appText) problems.push('Tessera has no LICENSE file')
  const files: Record<string, string> = {}
  // Tessera's licence is its own, shown whole; the texts below are the ones its packages refer to.
  if (appText) files[APPLICATION_LICENSE_FILE] = appText

  const packages = shippedPackages(root)
  const notices: LicenseNotice[] = []
  for (const pkg of packages) {
    const dir = path.join(root, pkg.dir)
    const manifestFile = path.join(dir, 'package.json')
    const manifest = fs.existsSync(manifestFile) ? readJson(manifestFile) : {}
    const id = pkg.license ?? (typeof manifest.license === 'string' ? manifest.license : undefined)
    if (!isLicenseId(id)) {
      problems.push(`${pkg.name}@${pkg.version} has no licence that is a single SPDX id (${String(id)})`)
      continue
    }
    const file = licenseFileOf(dir)
    const text = file ? fs.readFileSync(file, 'utf8') : undefined
    const copyright = text ? splitCopyright(text).copyright.join('\n') || (firstCopyrightLine(text) ?? '') : ''
    // The first copy of each licence is its text; the rest differ only in their copyright lines.
    if (text && !(textFileFor(id) in files)) files[textFileFor(id)] = text
    const url = homepageOf(manifest)
    notices.push({
      name: pkg.name,
      license: id,
      ...(pkg.version && { version: pkg.version }),
      ...(copyright && { copyright }),
      ...(url && { url })
    })
  }

  const ids = new Set(notices.map(n => n.license))
  for (const id of ids) if (!(textFileFor(id) in files)) problems.push(`No package ships the text of ${id}`)

  const declarations: LicenseDeclarations = {
    ...(isLicenseId(license) && { license }),
    ...(appText &&
      splitCopyright(appText).copyright.length > 0 && {
        copyright: splitCopyright(appText).copyright.join('\n')
      }),
    ...(appText && { licenseFile: APPLICATION_LICENSE_FILE }),
    licenses: [...ids].filter(id => textFileFor(id) in files).map(id => ({ id, file: textFileFor(id) })),
    notices
  }
  return { declarations, files, packages, problems }
}

/** Writes the declarations (`shell.json`) and the texts into a folder, replacing what was there. */
export function writeShellLicenses(collected: CollectedLicenses, outDir: string) {
  fs.rmSync(outDir, { recursive: true, force: true })
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, 'shell.json'), `${JSON.stringify(collected.declarations, null, 2)}\n`)
  for (const [name, text] of Object.entries(collected.files)) fs.writeFileSync(path.join(outDir, name), text)
}
