// core/fonts/FontService.ts
import {
  FONTS_EXTENSION_POINT,
  FONT_ROLES_EXTENSION_POINT,
  type Disposable,
  type ExtensionRegistry,
  type FontSettings,
  type FontsSnapshot,
  type Logger
} from '@tessera/types'
import { resolveFontFaces, resolveFontRoles } from '../../shared/fonts/resolveFonts'
import { DEFAULT_FONT_SETTINGS } from '../../shared/fonts/roles'
import { Emitter } from '../events'

export interface FontServiceOptions {
  /** The user's choices, as read from the options file. */
  settings?: FontSettings
  /** The URL a plugin's font file is served from. The shell passes its plugin protocol's. */
  fileUrl?: (pluginId: string, path: string) => string
  log?: Logger
}

/**
 * The font roles and fonts contributed to `shell.fontRoles` and `shell.fonts`, and the user's choices for them.
 * It resolves nothing for display: each window builds its typography from the snapshot (shared/fonts/roleStyles),
 * as it builds its colours from the theme. It only validates, collects and announces.
 */
export class FontService {
  private settings: FontSettings
  private roles: FontsSnapshot['roles'] = []
  private fonts: FontsSnapshot['fonts'] = []
  /** The system's text scale, as the platform last reported it. */
  private textScale = 1
  private published = ''
  private diagnosed = ''
  private readonly log?: Logger
  private readonly fileUrl: (pluginId: string, path: string) => string
  private readonly changed = new Emitter<FontsSnapshot>()
  private readonly subscription: Disposable

  /** Fires with the new snapshot when a contribution or the user's choices change. */
  readonly onDidChange = this.changed.event

  constructor(
    private readonly extensions: ExtensionRegistry,
    options: FontServiceOptions = {}
  ) {
    this.settings = structuredClone(options.settings ?? DEFAULT_FONT_SETTINGS)
    this.log = options.log
    this.fileUrl = options.fileUrl ?? ((pluginId, path) => `${pluginId}/${path}`)
    this.refresh()
    this.published = JSON.stringify(this.snapshot())
    this.subscription = extensions.onDidChange(({ point }) => {
      if (point === FONT_ROLES_EXTENSION_POINT || point === FONTS_EXTENSION_POINT) this.update()
    })
  }

  snapshot(): FontsSnapshot {
    return structuredClone({
      settings: this.settings,
      roles: this.roles,
      fonts: this.fonts,
      textScale: this.textScale
    })
  }

  /** The user applied new choices (already validated by the options service). */
  applySettings(settings: FontSettings) {
    this.settings = structuredClone(settings)
    this.update()
  }

  /**
   * The system's text size changed (or was first read). 1 is 100 %. Anything unusable reads as 1, and the value is
   * kept within what the platforms offer (50–300 %).
   */
  setTextScale(scale: number) {
    this.textScale = Number.isFinite(scale) && scale > 0 ? Math.min(3, Math.max(0.5, scale)) : 1
    this.update()
  }

  dispose() {
    this.subscription.dispose()
  }

  private refresh() {
    const { roles, diagnostics: roleIssues } = resolveFontRoles(
      this.extensions.getContributions(FONT_ROLES_EXTENSION_POINT)
    )
    const { fonts, diagnostics: fontIssues } = resolveFontFaces(
      this.extensions.getContributions(FONTS_EXTENSION_POINT),
      this.fileUrl
    )
    this.roles = roles
    this.fonts = fonts

    // Each problem is reported once, and again only when the set of problems changes.
    const diagnostics = [...roleIssues, ...fontIssues]
    const diagnosed = diagnostics.join('\n')
    if (diagnosed !== this.diagnosed) {
      this.diagnosed = diagnosed
      for (const message of diagnostics) this.log?.warn(`[fonts] ${message}`)
    }
  }

  private update() {
    this.refresh()
    const snapshot = this.snapshot()
    const json = JSON.stringify(snapshot)
    if (json === this.published) return
    this.published = json
    this.changed.fire(snapshot)
  }
}
