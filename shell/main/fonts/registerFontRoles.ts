// shell/main/fonts/registerFontRoles.ts
import { FONT_ROLES_EXTENSION_POINT, type Disposable, type PluginContext } from '@tessera/types'
import { SHELL_FONT_ROLES } from '../../../shared/fonts/roles'

/**
 * Contributes the shell's font roles to `shell.fontRoles`, the way a plugin contributes its own. The shell's are
 * the only roles with plain ids (`register`, not `shell.register`). See docs/font-roles-design.md.
 */
export function registerFontRoles(shell: PluginContext): Disposable[] {
  return SHELL_FONT_ROLES.map(role =>
    shell.extensions.contribute(shell.pluginId, FONT_ROLES_EXTENSION_POINT, role.id, role)
  )
}
