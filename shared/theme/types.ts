// shared/theme/types.ts — ids and channel names for theme contributions.
import { channelFor } from '@tessera/types'
import type { ThemeDescriptor } from '@tessera/types'
import { SHELL_CONTRIBUTOR_ID } from '../plugins/manifest'

const shell = (event: string) => channelFor(SHELL_CONTRIBUTOR_ID, event)

/** Extension point plugins contribute themes to. */
export const THEMES_EXTENSION_POINT = 'shell.themes'

/** The bundled Tessera theme, contributed by the theme-tessera plugin. */
export const DEFAULT_THEME_ID = 'theme-tessera.tessera'
/** Legacy theme id used before Tessera became a plugin. */
export const LEGACY_DEFAULT_THEME_ID = 'tessera.default'

/** @deprecated Compatibility fallback; Tessera is contributed by theme-tessera. */
export const DEFAULT_THEME: ThemeDescriptor = {
  id: DEFAULT_THEME_ID,
  label: 'Tessera',
  light: {
    primary: '#1976d2',
    secondary: '#9c27b0',
    error: '#d32f2f',
    warning: '#ed6c02',
    info: '#0288d1',
    success: '#2e7d32',
    background: { default: '#fafafa', paper: '#ffffff' },
    text: { primary: 'rgba(0, 0, 0, 0.87)', secondary: 'rgba(0, 0, 0, 0.6)' },
    divider: 'rgba(0, 0, 0, 0.12)'
  },
  dark: {
    primary: '#90caf9',
    secondary: '#ce93d8',
    error: '#f44336',
    warning: '#ffa726',
    info: '#29b6f6',
    success: '#66bb6a',
    background: { default: '#121212', paper: '#1e1e1e' },
    text: { primary: 'rgba(255, 255, 255, 0.87)', secondary: 'rgba(255, 255, 255, 0.6)' },
    divider: 'rgba(255, 255, 255, 0.12)'
  }
}

/** The `app.state` key of the application-wide selection. It already held `'light'` or `'dark'`. */
export const THEME_STATE_KEY = 'theme'
/** The `app.state` key of a window's override, by stable window key (`main` for the primary window). */
export const themeOverrideKey = (windowKey: string) => `shell.theme.${windowKey}`

// Request (renderer → main); answers for the sending window
export const THEME_GET = shell('theme.get') // → ThemeSnapshot
// Push event (main → renderer); carries the window id, so other windows ignore it
export const THEME_CHANGED = shell('theme.changed') // ThemeSnapshot
/**
 * Commands the shell registers for the theme, each acting on the focused window.
 *
 * These are only the per-window override: the application-wide selection is an option, chosen on the options
 * dialog's Appearance page and applied when the user applies — there is no command that sets it instantly, so
 * there is exactly one way to change it and one moment it takes effect (options-framework-design.md, decision 2).
 */
export const THEME_COMMANDS = {
  /** Argument: a `ThemeSelection`. */
  setForWindow: 'shell.theme.setForWindow',
  clearWindowOverride: 'shell.theme.clearWindowOverride'
} as const

/** Context keys describing the focused window's theme. */
export const themeKey = {
  mode: 'shell.theme.mode',
  id: 'shell.theme.id',
  /** True while the focused window has its own theme override. */
  overridden: 'shell.theme.overridden'
} as const

/**
 * Synchronous request (preload → main) for the sending window's `ThemeSnapshot`,
 * so the page's first render already knows its theme. Answers `null` when the
 * window is not known. Not routed through the IPC router, which is asynchronous.
 */
export const THEME_INITIAL = shell('theme.initial')

/** The command a View ▸ Theme ▸ This Window item runs to give the focused window theme `themeId`. Registered per theme. */
export const themeWindowUseCommand = (themeId: string) => `shell.theme.window.use.${themeId}`
