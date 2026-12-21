// What Tessera ships stays compatible with its own licence (MIT): every licence of an npm runtime package, a
// bundled plugin, a library it declares and a font it contributes is on the reviewed allow-list, or a named
// exception with a reason. The test trusts each declaration; what it guarantees is that a new licence is a
// deliberate decision, recorded in license-allow-list.json. Plugins a user installs are not Tessera's to ship and
// are not checked.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { TESSERA_FONTS } from '../../plugins/fonts-tessera/src/privileged'
import { parseManifest, type PluginManifest } from '../../shared/plugins/manifest'
import { collectShellLicenses } from '../../scripts/licenses/collect'

const ROOT = path.resolve(__dirname, '../..')

interface AllowList {
  allowed: string[]
  exceptions: { name: string; license: string; reason: string }[]
}
const ALLOW: AllowList = JSON.parse(fs.readFileSync(path.join(ROOT, 'license-allow-list.json'), 'utf8'))

/** Whether a thing may ship under a licence: the licence is allowed, or the thing is a reviewed exception. */
const accepted = (name: string, license: string) =>
  ALLOW.allowed.includes(license) || ALLOW.exceptions.some(e => e.name === name && e.license === license)

const bundledPlugins = fs
  .readdirSync(path.join(ROOT, 'plugins'), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && fs.existsSync(path.join(ROOT, 'plugins', entry.name, 'manifest.json')))
  .map(entry => {
    const dir = path.join(ROOT, 'plugins', entry.name)
    return { dir, manifest: parseManifest(JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'))) }
  })

const shell = collectShellLicenses(ROOT)
const shellTexts = (shell.declarations.licenses ?? []).map(text => text.id)
const textsOf = (manifest: PluginManifest) => (manifest.licenses ?? []).map(text => text.id)

describe('licences: the allow-list itself', () => {
  it('names each exception, its licence and why it was allowed', () => {
    for (const exception of ALLOW.exceptions) {
      expect(exception.name, JSON.stringify(exception)).toMatch(/\S/)
      expect(exception.license, JSON.stringify(exception)).toMatch(/\S/)
      expect(exception.reason, JSON.stringify(exception)).toMatch(/\S{3}/)
    }
  })

  it('never allows GPL or AGPL wholesale: bundling them would put Tessera’s own licence in question', () => {
    expect(ALLOW.allowed.filter(id => /^(A|L)?GPL/i.test(id))).toEqual([])
  })
})

describe('licences: Tessera itself', () => {
  it('is MIT, by its package.json, with its LICENSE beside it', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
    expect(pkg.license).toBe('MIT')
    expect(fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8')).toMatch(/^MIT License/)
  })
})

describe('licences: the npm packages the app ships', () => {
  it('can all be told, each with a text to show', () => {
    expect(shell.problems).toEqual([])
  })

  it('are all under an allowed licence', () => {
    const refused = (shell.declarations.notices ?? [])
      .filter(notice => !accepted(notice.name, notice.license))
      .map(notice => `${notice.name}@${notice.version}: ${notice.license}`)
    expect(refused).toEqual([])
  })

  it('include the runtime, which npm counts as development-only', () => {
    expect(shell.packages.map(p => p.name)).toContain('electron')
  })
})

describe('licences: the bundled plugins', () => {
  it.each(bundledPlugins.map(p => [p.manifest.id, p] as const))('%s declares only allowed licences', (_id, plugin) => {
    const { manifest, dir } = plugin
    if (manifest.license !== undefined) expect(accepted(manifest.name, manifest.license)).toBe(true)
    if (manifest.licenseFile !== undefined)
      expect(fs.existsSync(path.join(dir, manifest.licenseFile)), `${manifest.licenseFile} exists`).toBe(true)
    for (const text of manifest.licenses ?? []) {
      expect(accepted(manifest.name, text.id), text.id).toBe(true)
      expect(fs.existsSync(path.join(dir, text.file)), `${text.file} exists`).toBe(true)
    }
    for (const notice of manifest.notices ?? []) {
      expect(accepted(notice.name, notice.license), `${notice.name}: ${notice.license}`).toBe(true)
      expect([...textsOf(manifest), ...shellTexts], `${notice.name}'s licence has a text`).toContain(notice.license)
    }
  })

  it('ship each font under an allowed licence whose text the plugin declares', () => {
    const fontsPlugin = bundledPlugins.find(p => p.manifest.id === 'fonts-tessera')!
    for (const font of TESSERA_FONTS) {
      expect(accepted(font.family, font.license), `${font.family}: ${font.license}`).toBe(true)
      expect(textsOf(fontsPlugin.manifest), `${font.family}'s licence has a text`).toContain(font.license)
    }
  })
})
