// shell/main/licenses/registerLicenses.ts — Help ▸ Licences…: every licence Tessera ships something under, once,
// with Tessera, its plugins, their fonts and libraries listed under it. The shell's declarations are written at
// build time (scripts/collect-licenses.mts); each plugin's are in its manifest. See docs/font-roles-design.md#licences.
import fs from 'node:fs'
import path from 'node:path'
import type {
  DialogContribution,
  FontsSnapshot,
  LicenseDeclarations,
  Logger,
  PluginContext,
  PluginRuntime,
  ShellPrompts
} from '@tessera/types'
import { DIALOGS_EXTENSION_POINT, SHELL_PROMPTS_SERVICE } from '@tessera/types'
import { isInsidePath, licenseDeclarationProblems } from '../../../shared/licenses/declarations'
import {
  assembleLicenses,
  LICENSES_COMMANDS,
  LICENSES_DIALOG,
  LICENSES_DIALOG_MODULE,
  LICENSES_LIST,
  type LicenseSource
} from '../../../shared/licenses/list'
import { HELP_MENU, MENUS_EXTENSION_POINT, type MenuContribution } from '../../../shared/menus/types'
import type { PluginManifest } from '../../../shared/plugins/manifest'

/** A licence text bigger than this is not a licence. */
export const MAX_LICENSE_TEXT_BYTES = 256 * 1024

const DIALOG: DialogContribution = {
  id: LICENSES_DIALOG,
  title: 'Licences',
  module: LICENSES_DIALOG_MODULE,
  size: 'lg'
}

/** A group of its own, between Problems and About, so About Tessera stays the last item on the menu. */
const MENU: MenuContribution[] = [
  { kind: 'group', id: 'shell.licenses', parent: HELP_MENU, order: 9_500 },
  {
    kind: 'item',
    id: 'shell.help.licenses',
    label: 'Licen&ces…',
    parent: HELP_MENU,
    group: 'shell.licenses',
    command: LICENSES_COMMANDS.show
  }
]

export interface LicensesHost {
  /** The folder holding the shell's `shell.json` and texts: `dist/licenses`. */
  shellDir: string
  appName: string
  appVersion: string
  plugins(): readonly { manifest: PluginManifest; location: string; origin?: string }[]
  fonts(): FontsSnapshot
  log: Logger
}

/** A declared text, read from inside its folder only, and only if it is the size of a licence. */
export function readLicenseText(base: string, file: string, log: Logger): string | undefined {
  if (!isInsidePath(file)) return undefined
  const full = path.resolve(base, file)
  if (path.relative(path.resolve(base), full).startsWith('..')) return undefined
  try {
    if (fs.statSync(full).size > MAX_LICENSE_TEXT_BYTES) {
      log.warn(`[licenses] ${full} is too large to be a licence`)
      return undefined
    }
    return fs.readFileSync(full, 'utf8')
  } catch (err) {
    log.warn(`[licenses] Could not read ${full}: ${err instanceof Error ? err.message : String(err)}`)
    return undefined
  }
}

/** The shell's declarations, as the build wrote them. Missing (an unbuilt checkout), Tessera is listed bare. */
export function readShellDeclarations(shellDir: string, log: Logger): LicenseDeclarations {
  const file = path.join(shellDir, 'shell.json')
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
    const problems = licenseDeclarationProblems(raw)
    if (problems.length > 0) {
      log.warn(`[licenses] ${file}: ${problems.join('; ')}`)
      return {}
    }
    return raw as LicenseDeclarations
  } catch (err) {
    log.warn(`[licenses] Could not read ${file} (run npm run build:licenses): ${String(err)}`)
    return {}
  }
}

/** Everything that declares licences: the shell first, then each plugin found, enabled or not. */
export function licenseSources(host: LicensesHost): LicenseSource[] {
  const shell: LicenseSource = {
    name: host.appName,
    version: host.appVersion,
    kind: 'application',
    bundled: true,
    declarations: readShellDeclarations(host.shellDir, host.log),
    readText: file => readLicenseText(host.shellDir, file, host.log)
  }
  const plugins = host.plugins().map(({ manifest, location, origin }): LicenseSource => ({
    name: manifest.name,
    version: manifest.version,
    kind: 'plugin',
    bundled: origin === 'bundled',
    declarations: manifest,
    readText: file => readLicenseText(location, file, host.log)
  }))
  return [shell, ...plugins]
}

export function registerLicenses(shell: PluginContext, runtime: Pick<PluginRuntime, 'services'>, host: LicensesHost) {
  shell.extensions.contribute(shell.pluginId, DIALOGS_EXTENSION_POINT, DIALOG.id, DIALOG)
  for (const contribution of MENU)
    shell.extensions.contribute(shell.pluginId, MENUS_EXTENSION_POINT, contribution.id, contribution)

  shell.ipc.register(LICENSES_LIST, () => {
    const names = new Map(host.plugins().map(({ manifest }) => [manifest.id, manifest.name]))
    const fonts = host.fonts().fonts.map(font => ({
      family: font.family,
      license: font.license,
      copyright: font.copyright,
      from: names.get(font.pluginId) ?? font.pluginId
    }))
    return assembleLicenses(licenseSources(host), fonts)
  })
  shell.commands.register(LICENSES_COMMANDS.show, async () => {
    await runtime.services.get<ShellPrompts>(SHELL_PROMPTS_SERVICE).show(LICENSES_DIALOG)
  })
}
