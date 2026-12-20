// @vitest-environment node
// Phase 3 of the font roles: the system text size, plugin files without renderer code, and the bundled fonts.
import { describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { FONTS_EXTENSION_POINT } from '@tessera/types'
import { FontService } from '../../core/fonts/FontService'
import { ExtensionRegistryImpl } from '../../core/extensions/ExtensionRegistry'
import { resolveFontFaces } from '../../shared/fonts/resolveFonts'
import { parseGnomeTextScale, parseWindowsTextScale, readSystemTextScale } from '../../shell/main/fonts/systemTextScale'
import { pluginFilesRoot } from '../../shell/main/plugins/pluginFilesRoot'
import { TESSERA_FONTS, activate } from '../../plugins/fonts-tessera/src/privileged'
import { createLogger } from '../helpers/runtime'

const root = path.resolve(__dirname, '../..')

describe('the system text scale', () => {
  it("reads Windows' Text size from the registry's hex percentage", () => {
    const output =
      '\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Accessibility\r\n    TextScaleFactor    REG_DWORD    0x7d\r\n'
    expect(parseWindowsTextScale(output)).toBe(1.25)
    expect(parseWindowsTextScale('    TextScaleFactor    REG_DWORD    0xe1')).toBe(2.25)
    // Out of the range Windows offers, or not there at all: 100 %.
    expect(parseWindowsTextScale('    TextScaleFactor    REG_DWORD    0x32')).toBe(1)
    expect(parseWindowsTextScale('ERROR: The system was unable to find the specified registry key or value.')).toBe(1)
  })

  it("reads GNOME's text-scaling factor", () => {
    expect(parseGnomeTextScale('1.25\n')).toBe(1.25)
    expect(parseGnomeTextScale('nonsense')).toBe(1)
    expect(parseGnomeTextScale('12')).toBe(1)
  })

  it('asks the right program on each platform, and is 1 where there is nothing to ask or it fails', async () => {
    const run = vi.fn(async (file: string) => (file === 'reg' ? 'TextScaleFactor    REG_DWORD    0x96' : '1.5'))
    expect(await readSystemTextScale('win32', run)).toBe(1.5)
    expect(run).toHaveBeenLastCalledWith('reg', [
      'query',
      'HKCU\\Software\\Microsoft\\Accessibility',
      '/v',
      'TextScaleFactor'
    ])
    expect(await readSystemTextScale('linux', run)).toBe(1.5)
    expect(run).toHaveBeenLastCalledWith('gsettings', ['get', 'org.gnome.desktop.interface', 'text-scaling-factor'])

    expect(await readSystemTextScale('darwin', run)).toBe(1)
    const failing = vi.fn(async () => {
      throw new Error('gsettings: not found')
    })
    expect(await readSystemTextScale('linux', failing)).toBe(1)
  })

  it('reaches the snapshot, kept within what the platforms offer', () => {
    const fonts = new FontService(new ExtensionRegistryImpl())
    const seen: number[] = []
    fonts.onDidChange(snapshot => seen.push(snapshot.textScale))

    fonts.setTextScale(1.25)
    fonts.setTextScale(1.25) // unchanged: not announced again
    fonts.setTextScale(10)
    fonts.setTextScale(Number.NaN)
    expect(seen).toEqual([1.25, 3, 1])
  })
})

describe('pluginFilesRoot', () => {
  it("serves a renderer plugin's entry folder, else a static renderer/ folder, else nothing", () => {
    const isDirectory = (dir: string) => dir === path.resolve('/p/fonts/renderer')
    expect(pluginFilesRoot('/p/views', { renderer: { entry: 'renderer/remoteEntry.js' } }, isDirectory)).toBe(
      path.resolve('/p/views/renderer')
    )
    expect(pluginFilesRoot('/p/fonts', {}, isDirectory)).toBe(path.resolve('/p/fonts/renderer'))
    expect(pluginFilesRoot('/p/theme', {}, isDirectory)).toBeUndefined()
  })
})

describe('the fonts-tessera plugin', () => {
  const pluginDir = path.join(root, 'plugins/fonts-tessera')
  const url = (pluginId: string, file: string) => `tessera-plugin://${pluginId}/${file}`

  it('contributes five valid fonts, one of them monospace', () => {
    const { fonts, diagnostics } = resolveFontFaces(
      TESSERA_FONTS.map(impl => ({ contributor: 'fonts-tessera', impl })),
      url
    )
    expect(diagnostics).toEqual([])
    expect(fonts.map(f => f.family)).toEqual([
      'Inter',
      'Source Sans 3',
      'Source Serif 4',
      'Atkinson Hyperlegible Next',
      'JetBrains Mono'
    ])
    expect(fonts.filter(f => f.monospace).map(f => f.id)).toEqual(['fonts-tessera.mono'])
    expect(new Set(fonts.map(f => f.license))).toEqual(new Set(['OFL-1.1']))
  })

  it('ships every file it names, as a woff2 file, with its licence beside it', () => {
    const fontsDir = path.join(pluginDir, 'renderer')
    for (const font of TESSERA_FONTS) {
      for (const file of font.files) {
        const bytes = fs.readFileSync(path.join(fontsDir, file.path))
        expect(bytes.subarray(0, 4).toString('latin1'), file.path).toBe('wOF2')
      }
    }
    const licences = fs.readdirSync(path.join(fontsDir, 'fonts/licenses'))
    expect(licences).toHaveLength(TESSERA_FONTS.length)
    for (const licence of licences) {
      expect(fs.readFileSync(path.join(fontsDir, 'fonts/licenses', licence), 'utf8')).toContain(
        'SIL Open Font License, Version 1.1'
      )
    }
  })

  it('serves its files from its static renderer folder, having no renderer code', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(pluginDir, 'manifest.json'), 'utf8'))
    expect(manifest.renderer).toBeUndefined()
    expect(pluginFilesRoot(pluginDir, manifest)).toBe(path.join(pluginDir, 'renderer'))
  })

  it('contributes its fonts when it activates', () => {
    const extensions = new ExtensionRegistryImpl()
    const subscriptions: { dispose(): void }[] = []
    activate({
      pluginId: 'fonts-tessera',
      extensions,
      subscriptions
    } as never)
    const fonts = new FontService(extensions, { log: createLogger() })
    expect(fonts.snapshot().fonts.map(f => f.id)).toEqual(TESSERA_FONTS.map(f => f.id))
    expect(extensions.getContributions(FONTS_EXTENSION_POINT)).toHaveLength(5)
    expect(subscriptions).toHaveLength(5)
  })
})
