// shell/renderer/theme/createShellTheme.ts
import { createTheme } from '@mui/material'
import type { Theme, TypographyVariantsOptions } from '@mui/material/styles'
import type { FontsSnapshot, ThemeDescriptor, ThemeMode } from '@tessera/types'
import { roleStyles } from '../../../shared/fonts/roleStyles'
import type { RoleStyle } from '../../../shared/fonts/roleStyles'
import { tokensFor } from '../../../shared/theme/tokens'

/** The operating system's own UI font. */
export { FONT_STACK, MONO_STACK } from '../../../shared/fonts/roleStyles'

/**
 * The element each of the shell's roles renders as, when a `Typography` is given only a variant. `heading` is `h6`,
 * as MUI's `subtitle1`/`subtitle2` were, so moving to roles left every page's outline as it was. Give a heading
 * its level with `component` where the outline matters.
 */
const ROLE_ELEMENTS: Record<string, string> = { title: 'h2', heading: 'h6', body: 'p' }

export interface ShellThemeOptions {
  /**
   * The user asked the system for less motion: no transitions, and no ripple on buttons. Transitions come from
   * the theme, so everything built on it (tabs, buttons, the splitter) follows.
   */
  reducedMotion?: boolean
  /**
   * The font roles and the user's choices for them. Without it, the shell's roles with their defaults: what a
   * theme preview or a test gets when there is no snapshot.
   */
  fonts?: FontsSnapshot
}

/**
 * The typography: one variant per font role, and MUI's own variants as aliases of a role, so code and components
 * that ask for `body2` or `h6` get the role it stands for. Views should name the role. `fontSize` is the base, so
 * what MUI sizes in `rem` itself (icons, chips) scales with the text.
 */
function typographyFor(fonts: FontsSnapshot | undefined) {
  const { baseSize, roles } = roleStyles(fonts)
  const alias = (role: string): RoleStyle => roles[role]
  const typography: TypographyVariantsOptions = {
    fontFamily: roles.body.fontFamily,
    fontSize: baseSize,
    ...roles,
    h1: alias('title'),
    h2: alias('title'),
    h3: alias('title'),
    h4: alias('title'),
    h5: alias('title'),
    h6: alias('title'),
    subtitle1: alias('heading'),
    subtitle2: alias('heading'),
    body1: alias('body'),
    body2: alias('body'),
    caption: alias('caption'),
    // MUI's overline keeps its capitals and letter spacing.
    overline: alias('caption'),
    // Buttons keep the case they were written in: "Reset sample", not "RESET SAMPLE".
    button: { ...alias('control'), textTransform: 'none' as const }
  }
  return { typography, roles }
}

/**
 * The MUI theme for a theme descriptor in a mode: the descriptor's tokens over
 * the shell's, with the shell's typography and compact density, which plugin
 * themes can't change. One place to edit for a change of design.
 */
export function createShellTheme(
  descriptor: ThemeDescriptor,
  mode: ThemeMode,
  { reducedMotion = false, fonts }: ShellThemeOptions = {}
): Theme {
  const tokens = tokensFor(descriptor, mode)
  const { typography, roles } = typographyFor(fonts)
  // Every role renders as a `span` unless it has an element of its own; MUI's variants keep theirs.
  const variantMapping = Object.fromEntries(Object.keys(roles).map(role => [role, ROLE_ELEMENTS[role] ?? 'span']))

  return createTheme({
    palette: {
      mode,
      primary: { main: tokens.primary },
      secondary: { main: tokens.secondary },
      error: { main: tokens.error },
      warning: { main: tokens.warning },
      info: { main: tokens.info },
      success: { main: tokens.success },
      background: tokens.background,
      text: tokens.text,
      divider: tokens.divider
    },
    typography,
    shape: { borderRadius: 4 },
    ...(reducedMotion && { transitions: { create: () => 'none' } }),
    // Compact: a desktop data-entry application, not a marketing site. See "Re-evaluate density" in docs/todo.md.
    components: {
      ...(reducedMotion && { MuiButtonBase: { defaultProps: { disableRipple: true } } }),
      // Font roles: what each component's text is for. Anything else follows its MUI variant's alias.
      MuiTypography: { defaultProps: { variantMapping } },
      MuiMenuItem: { styleOverrides: { root: roles.menu } },
      // Data tables: column headers are labels, and every row is register text, with tabular figures.
      MuiTableCell: { styleOverrides: { head: roles.label, body: roles.register } },
      MuiButton: { defaultProps: { size: 'small' } },
      MuiIconButton: { defaultProps: { size: 'small' } },
      MuiTextField: { defaultProps: { size: 'small', margin: 'dense' } },
      MuiFormControl: { defaultProps: { size: 'small', margin: 'dense' } },
      MuiTab: { styleOverrides: { root: { minHeight: 36, textTransform: 'none' } } },
      MuiTabs: {
        styleOverrides: {
          root: { minHeight: 36 },
          // In forced-colors (high contrast) mode the system replaces background colours, which would make the
          // selected tab's underline vanish; keep it, in the system's highlight colour.
          indicator: { '@media (forced-colors: active)': { forcedColorAdjust: 'none', backgroundColor: 'Highlight' } }
        }
      },
      MuiToolbar: { defaultProps: { variant: 'dense' } }
    }
  })
}
