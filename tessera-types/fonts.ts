// Font roles: what a piece of text is for, and the fonts the user can give each role.
// See docs/font-roles-design.md.

/** Extension point for font roles. The shell contributes the standard roles; a plugin's ids are prefixed with its id. */
export const FONT_ROLES_EXTENSION_POINT = 'shell.fontRoles'

/** Extension point for fonts: `woff2` files a plugin serves, with the licence that covers them. */
export const FONTS_EXTENSION_POINT = 'shell.fonts'

/** Where a role's font comes from. */
export type FontChoice =
  /** The system UI font, or the system monospace font for a monospace role. */
  | { kind: 'system' }
  /** A `shell.fonts` contribution, by id: `fonts-tessera.inter`. */
  | { kind: 'contributed'; id: string }
  /** A family installed on this machine. */
  | { kind: 'installed'; family: string }

/** A role, as contributed to `shell.fontRoles`. Declarative data, validated by the shell. */
export interface FontRoleDescriptor {
  /** The shell's roles have plain ids (`register`). A plugin's are prefixed with its id (`charts.axis`). */
  id: string
  /** Shown on the Fonts page. */
  label: string
  /** One line on the Fonts page: what the role is for. */
  description: string
  /** Where the role is listed among its contributor's roles. */
  order?: number
  defaults: {
    /** The font the role uses until the user picks another. */
    font: FontChoice
    /** A multiple of the base size. */
    size: number
    /** 100–900, in steps of 100. */
    weight: number
  }
  /** Unitless, a multiple of the size. */
  lineHeight: number
  /** Properties that come with the role and that the user can't change. */
  features?: { tabularFigures?: boolean; monospace?: boolean }
}

/** One `woff2` file of a contributed font. */
export interface FontFile {
  /** Relative to the plugin's renderer folder, served as `tessera-plugin://<pluginId>/<path>`. */
  path: string
  /** A single weight, or the range a variable font covers. */
  weight: number | [min: number, max: number]
}

/** A font, as contributed to `shell.fonts`. Upright faces only. */
export interface FontDescriptor {
  /** Prefixed with the contributing plugin's id: `fonts-tessera.inter`. */
  id: string
  /** The name the user sees: `Inter`. */
  family: string
  files: FontFile[]
  /** Offered first for monospace roles. */
  monospace?: boolean
  /** The SPDX id of the licence that covers the font: `OFL-1.1`. */
  license: string
  /** The font's copyright line, shown under its licence. */
  copyright: string
}

/** A contributed font file, as the renderer receives it: with the URL it is served from. */
export interface ResolvedFontFile extends FontFile {
  url: string
}

/** A valid `shell.fonts` contribution, as the renderer receives it. */
export interface ResolvedFont extends Omit<FontDescriptor, 'files'> {
  /** The plugin that contributed it, whose folder serves its files. */
  pluginId: string
  files: ResolvedFontFile[]
}

/** What the user changed for one role. Anything omitted comes from the role's defaults. */
export interface FontRoleSetting {
  font?: FontChoice
  /** A multiple of the base size. */
  size?: number
  /** 100–900, in steps of 100. */
  weight?: number
}

/** The user's font choices: the `fonts` branch of the shell's options. */
export interface FontSettings {
  /** Pixels, before the system text scale. */
  baseSize: number
  /** Multiply `baseSize` by the system's text scale. */
  followSystemTextSize: boolean
  /** Only what the user changed, keyed by role id. */
  roles: Record<string, FontRoleSetting>
}

/** Everything a window needs to build its typography. Travels in the `ThemeSnapshot`. */
export interface FontsSnapshot {
  settings: FontSettings
  /** Every valid `shell.fontRoles` contribution: the shell's first, then plugins' in registration order. */
  roles: FontRoleDescriptor[]
  /** Every valid `shell.fonts` contribution, with the URL of each file. */
  fonts: ResolvedFont[]
  /** The system's text scale (1 = 100 %). Applied only while `settings.followSystemTextSize` is on. */
  textScale: number
}
