// tessera-types/licenses.ts — how a plugin says what licences cover what it ships. See docs/font-roles-design.md#licences.

/** A licence's text that a plugin ships: the licence's SPDX id, and the file holding it, relative to the plugin's folder. */
export interface LicenseText {
  id: string
  file: string
}

/** Something a plugin ships that someone else made — a library, an icon set — and the licence it is under. */
export interface LicenseNotice {
  name: string
  /** An SPDX id: `MIT`. Its text must be declared, by this plugin or by another (the shell declares the common ones). */
  license: string
  version?: string
  /** Its copyright line, shown under its licence: `Copyright (c) 2014 Call-Em-All`. */
  copyright?: string
  url?: string
}

/**
 * What a plugin's manifest says about licences: its own, the texts it ships, and the third-party things in it. A
 * contributed font names its licence in its descriptor, and that licence's text must be declared here. The shell
 * declares Tessera's own and its libraries' the same way. The licence list shows each licence's text once, with
 * every font, plugin and library under it.
 */
export interface LicenseDeclarations {
  /** The SPDX id of the plugin's own licence. */
  license?: string
  /** The plugin's own copyright line. */
  copyright?: string
  /**
   * The plugin's own licence, as written: the file, relative to its folder. Tessera's is its LICENSE, shown whole
   * on a tab of its own. A plugin's stands in as its licence's text if no one declares that one in `licenses`.
   */
  licenseFile?: string
  licenses?: LicenseText[]
  notices?: LicenseNotice[]
}
