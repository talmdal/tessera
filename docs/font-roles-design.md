# Design note: font roles

|             |                                                                                                                                                                                                                                                                                                                                                                            |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status**  | Phases 1 (model, extension points, theme), 2 (views migrated), 3 (bundled fonts, system text size) 4 (the Fonts page) and 5 (licences) done; see [Phase 1](#phase-1-results), [Phase 2](#phase-2-results), [Phase 3](#phase-3-results), [Phase 4](#phase-4-results) and [Phase 5 results](#phase-5-results). All open questions are answered (see [Decisions](#decisions)) |
| **Date**    | 2026-12-19                                                                                                                                                                                                                                                                                                                                                                 |
| **Scope**   | What a piece of text is for (its _font role_), the font, size and weight each role uses, how views ask for a role instead of a font, the `shell.fontRoles` and `shell.fonts` extension points, the **Appearance ▸ Fonts** options page, and the fonts bundled with Tessera                                                                                                 |
| **Related** | [theming-design.md](theming-design.md) (decision 9, "the OS font stack", which this replaces), [options-framework-design.md](options-framework-design.md) ([Appearance](options-framework-design.md#appearance-the-theme-becomes-an-option)), [todo.md](todo.md)                                                                                                           |

- [Summary](#summary)
- [Context](#context)
- [Goals and non-goals](#goals-and-non-goals)
- [Decisions](#decisions)
- [The roles](#the-roles)
- [Extension points](#extension-points)
- [The stored option](#the-stored-option)
- [Fonts: installed and contributed](#fonts-installed-and-contributed)
- [Following the system text size](#following-the-system-text-size)
- [How a view asks for a role](#how-a-view-asks-for-a-role)
- [From option to screen](#from-option-to-screen)
- [The Fonts page](#the-fonts-page)
- [Migrating existing views](#migrating-existing-views)
- [Testing](#testing)
- [Alternatives considered](#alternatives-considered)
- [Phases](#phases)
- [Licences](#licences)
- [Phase 1 results](#phase-1-results)
- [Phase 2 results](#phase-2-results)
- [Phase 3 results](#phase-3-results)
- [Phase 4 results](#phase-4-results)
- [Phase 5 results](#phase-5-results)

## Summary

**A view says what its text is for, never what font it is in.** A _font role_
names a purpose: a heading, a menu, a row in a register. Each role has a font,
a size and a weight, and the user can change all three on a new
**Tools ▸ Options ▸ Appearance ▸ Fonts** page.

- **Roles, not fonts.** A view or plugin asks for `heading` or `register`. It
  never sets `fontFamily`, `fontSize` or `fontWeight`. A test enforces this.
- **One base size.** A role's size is a multiple of one base size. Changing
  the base scales all text in one step, and the roles keep their proportions.
  By default the base also follows the system's text-size setting.
- **Everything is a contribution.** Roles come in through a `shell.fontRoles`
  extension point and fonts through `shell.fonts`, as themes do through
  `shell.themes`. The shell contributes the standard roles. A built-in
  `fonts-tessera` plugin contributes the five bundled open-source fonts. A
  later plugin can add a font or a role the same way, with no change to the
  shell.
- **Installed or contributed fonts.** The user can pick any font installed on
  the system, or a contributed one. Contributed fonts look the same on every
  platform.
- **Shell-owned settings.** The user's choices are the `fonts` branch of the
  shell's options, next to `appearance`. They are read before any plugin loads and applied on
  the same no-flash path as the theme. Plugins can contribute roles and fonts,
  but can't change the user's choices. Themes can't change them either.
- **The defaults stay close to today's look.** The first phase changes the
  mechanism. The only visible changes come from MUI variants that had
  different sizes now sharing one role (see
  [Phase 1 results](#phase-1-results)).

## Context

Typography today is one line in
[createShellTheme.ts](../shell/renderer/theme/createShellTheme.ts):

```ts
typography: { fontFamily: FONT_STACK, fontSize: 13, button: { textTransform: 'none' } },
```

Every view then chooses its own look:

- MUI variants picked for their size, not their purpose: `h6` for a view
  title, `subtitle1`/`subtitle2` for section headings, `body2` for most text,
  `caption` for hints.
- Hard-coded sizes and weights: `fontSize: '0.7rem'` on chips in the
  navigator and recurring view, `'0.75em'` for secondary text, `fontSize: 12`
  in the Logs and Problems dialogs, `'0.8125rem'` and `fontWeight: 400` in the
  menu bar, `fontWeight: 600` for emphasis in the register, the book tree and
  the navigator.
- `fontVariantNumeric: 'tabular-nums'` repeated in each plugin that shows an
  amount (`display.tsx` in accounts, exchange and recurring, the register,
  the reconcile panel).

So the user can't make text bigger, a heading in one plugin doesn't match a
heading in another, and changing the design means editing every view.
Theming decision 9 ("the OS font stack") and the non-goal "bundled fonts"
were right for the first version. This design replaces both.

## Goals and non-goals

**Goals**

- A standard set of roles that covers the text in the shell and the bundled
  plugins.
- Per role: a font, a size and a weight, editable on one options page.
- One base size that scales all text proportionally, following the system
  text size by default.
- Roles and fonts are extension-point contributions, so a plugin can add
  either one without a shell change.
- A font picker that lists the installed fonts and the contributed ones.
- Views and plugins can't set a font, size or weight directly. They pick a
  role, and may ask for _emphasis_ within it.
- Changes take effect in every window on Apply or OK, with no restart.
- No flash: a window still shows only once its fonts are loaded.

**Non-goals (for now)**

- **Showing licences.** Every contributed font names its licence from the
  start (see [Extension points](#extension-points)). Showing licences needs a
  place in the UI to show them, which is a separate change at the end (see
  [Phases](#phases)). A release must not ship the fonts before that change
  lands.
- Per-window font overrides. Themes can be overridden per window, but fonts
  are an application-wide option only.
- Fonts in themes. A theme stays colour data, as theming decision 18 says.
- Changing Electron's page zoom. Zoom scales layout as well as text, so it is
  a separate feature.
- Italics. No role uses them, and contributed fonts ship upright faces only.
- Line height and letter spacing as user settings. Each role's
  contribution sets them.

## Decisions

| #   | Decision                                                                                                                         | Notes                                                                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Views specify a role, never a font**                                                                                           | Enforced by a source-scanning test (see [Testing](#testing))                                                                     |
| 2   | Each role has a **font, a size and a weight**                                                                                    | Nothing else is user-configurable per role                                                                                       |
| 3   | A role's size is a **ratio of one base size**                                                                                    | Scaling is one setting                                                                                                           |
| 4   | Sizes are **shown and entered in pixels**                                                                                        | The page converts the pixels to a ratio of the base size when it stores them, so scaling still works                             |
| 5   | **Roles are contributed** through `shell.fontRoles`. The shell contributes the standard set                                      | Plugin roles are prefixed with the plugin id. The plain names belong to the shell                                                |
| 6   | **Fonts are contributed** through `shell.fonts`. The built-in `fonts-tessera` plugin contributes the bundled five                | Installed system fonts are offered too. Contributions are declarative data (files and metadata), like themes                     |
| 7   | Bundled fonts: **Inter, Source Sans 3, Source Serif 4, Atkinson Hyperlegible, JetBrains Mono**                                   | All under the Open Font License (OFL). See [Contributed fonts](#contributed-fonts)                                               |
| 8   | `figures` stays **separate from `register`**, and there is a **`small`** role                                                    | Numbers need their own formatting. A register is a little wider than other text                                                  |
| 9   | Settings are stored in the **`shell` options namespace, under `fonts`** (next to `appearance`), as **changes from the defaults** | Tier 0, read before plugins, like the theme. No migration: stored values are merged over the defaults                            |
| 10  | Roles are **MUI typography variants**. Plugins use them through `@tessera/ui`                                                    | `Typography variant`, `sx.typography`, `roleSx`. MUI's own variants become aliases for roles                                     |
| 11  | **Emphasis is relative to the role** (`strong`), not a weight                                                                    |                                                                                                                                  |
| 12  | Tabular figures and monospace are **properties of the role**, set by its contribution                                            | Not a user setting. Views stop setting `fontVariantNumeric`                                                                      |
| 13  | **The base size follows the system text size by default**                                                                        | A checkbox turns this off. See [Following the system text size](#following-the-system-text-size)                                 |
| 14  | **The defaults stay close to today's look**                                                                                      | The OS font stack, base 13 px, and ratios that match today's `body2`, `h6`, `caption` and `button`                               |
| 15  | Anything missing **falls back and keeps the stored choice**                                                                      | This covers an uninstalled font, a removed plugin's font, and a removed plugin's role. It matches how a missing theme is handled |
| 16  | Plugins **read** the user's choices and can't change them                                                                        | Same as theming decision 17                                                                                                      |
| 17  | Theme previews **use the user's fonts**                                                                                          | They are built through the same `createShellTheme`                                                                               |
| 18  | Licences are shown by a **separate, later change** that adds a UI for them                                                       | Each font must name its licence from phase 1, so that change only has to display it                                              |
| 19  | **A plugin owns only its own data.** It can add roles and fonts, but can't change the shell's roles or their defaults            | Only the user changes a shell role, on the Fonts page                                                                            |
| 20  | **Any declared licence is accepted.** Each licence is shown once, however many fonts or plugins use it                           | The licence list groups by licence and names everything each one covers                                                          |
| 21  | Fonts declare licences through **the same mechanism plugins use**, and Tessera's own licences are declared that way too          | One mechanism, defined by the licence change. See [Licences](#licences)                                                          |
| 22  | **No italics**                                                                                                                   | No role needs them                                                                                                               |

## The roles

The shell contributes these roles. Their sizes are ratios of the base size
(13 px by default).

| Role       | What it is for                                            | Today                                     | Default size     | Default weight | Set by the contribution |
| ---------- | --------------------------------------------------------- | ----------------------------------------- | ---------------- | -------------- | ----------------------- |
| `title`    | A view's or dialog's title                                | `h6`, `h5`, `DialogTitle`                 | 1.43 (≈18.6 px)  | 500            |                         |
| `heading`  | A section heading inside a view, dialog or options page   | `subtitle1`, `subtitle2`                  | 1.0 (13 px)      | 600            |                         |
| `body`     | Ordinary text: paragraphs, list items, tree rows          | `body1`, `body2`                          | 1.0 (13 px)      | 400            |                         |
| `caption`  | Secondary text: hints, help text, metadata                | `caption`, `overline`, `0.75em`           | 0.857 (≈11.1 px) | 400            |                         |
| `small`    | The smallest text: chips, badges, footnotes               | chips at `0.7rem`                         | 0.77 (10 px)     | 400            |                         |
| `label`    | Table column headers and the headings of groups of fields | header cells at 500 (600 in the register) | 1.0 (13 px)      | 500            |                         |
| `control`  | Text on buttons, tabs and toggles                         | MUI `button`, `Tab`, `ToggleButton`       | 1.0 (13 px)      | 500            | no text transform       |
| `menu`     | The menu bar, menus and context menus                     | `MenuBar` `0.8125rem`/400                 | 1.0 (13 px)      | 400            |                         |
| `register` | Rows of a register and other data tables                  | `TableCell` in the register, statements   | 1.0 (13 px)      | 400            | tabular figures         |
| `figures`  | Amounts and balances, wherever they appear                | `display.tsx` amounts, reconcile summary  | 1.0 (13 px)      | 400            | tabular figures         |
| `code`     | Logs, problem details, raw file contents                  | Logs/Problems dialogs at 12 px            | 0.923 (12 px)    | 400            | monospace               |

"Set by the contribution" lists properties that come with the role and can't
be changed by the user, because the role's purpose depends on them. Every
role's default font is the system font, except `code`, whose default is the
system monospace font.

Rules:

- **Emphasis.** A view can ask for a role's `strong` form. Its weight is
  `max(weight + 200, 600)`, capped at 900. This replaces `fontWeight: 600` on
  book rows, the register's changed cells, and similar places.
- **Line height** comes from each role's contribution (tight for `register`,
  `menu` and `small`, looser for `body`). It scales with the size.
- **Bounds.** The base size can be 9–24 px. A role's ratio can be 0.5–2.5.
  The weight is 100–900 in steps of 100. Values outside these bounds fail
  validation, as other options do.

## Extension points

Roles and fonts are contributed in the same way as themes: declarative data
through the extension registry, validated strictly, and skipped with a
`[fonts]` warning when invalid. The first of two contributions with the same
id wins.

### `shell.fontRoles`

```ts
// tessera-types/fonts.ts
export interface FontRoleDescriptor {
  /** The shell's roles have plain ids (`register`). A plugin's are prefixed with its id (`charts.axis`). */
  id: string
  /** Shown on the Fonts page. */
  label: string
  /** One line on the Fonts page: what the role is for. */
  description: string
  /** Where the role is listed on the page. The shell's roles come first, then each plugin's under the plugin's name. */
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
```

The shell contributes its roles under its own contributor id, the way the
theme plugin contributes `theme-tessera.tessera`. A plugin role:

- is listed on the Fonts page in a group under the plugin's name;
- is reached from views with `sx={{ typography: 'charts.axis' }}` or
  `roleSx('charts.axis')`, because the typed `variant` prop only knows the
  shell's roles;
- keeps the user's stored settings if its plugin is removed. They apply again
  when the plugin returns (decision 15).

A plugin can add roles, but it can't change the shell's roles or their
defaults, and it can't change another plugin's roles (decision 19). Only the
user changes those, on the Fonts page.

### `shell.fonts`

```ts
export interface FontDescriptor {
  /** Prefixed with the contributing plugin's id: `fonts-tessera.inter`. */
  id: string
  /** The name the user sees: `Inter`. */
  family: string
  /**
   * `woff2` files under the plugin's renderer folder (or, for a plugin without renderer code, its static
   * `renderer/` folder), served as `tessera-plugin://<pluginId>/<path>`.
   */
  files: { path: string; weight: number | [min: number, max: number] }[]
  /** Offered first for monospace roles. */
  monospace?: boolean
  /** Required. The SPDX id of a licence the contributing plugin declares (see Licences): `OFL-1.1`. */
  license: string
  /** The font's copyright line, shown under its licence. */
  copyright: string
}
```

- **Validation.** A font is rejected if its id is not prefixed by the
  contributing plugin, if a file is not `woff2` or sits outside the plugin's
  folder, if a weight is outside 100–900, or if `license` or `copyright` is
  missing. Until the licence change lands, `license` is checked only as an
  SPDX id. After that, it must also name a licence the plugin declares.
  Contributed fonts are upright faces only (decision 22).
- **Font-face name.** The shell declares each contributed font (through the
  CSS Font Loading API, one `FontFace` per file) under its id (for example
  `"fonts-tessera.inter"`), not its family name. A different copy installed on the system is therefore never
  used by mistake.
- **Fonts are data, not code.** A plugin can contribute only files that its
  own folder serves through `tessera-plugin://`.

## The stored option

```ts
/** Where a role's font comes from. */
export type FontChoice =
  | { kind: 'system' } // the system UI font (or the system monospace font for a monospace role)
  | { kind: 'contributed'; id: string } // a `shell.fonts` contribution, e.g. `fonts-tessera.inter`
  | { kind: 'installed'; family: string } // a family installed on this machine

export interface FontRoleSetting {
  font?: FontChoice
  /** A multiple of `baseSize`. */
  size?: number
  weight?: number
}

export interface FontSettings {
  /** Pixels, before the system text scale. */
  baseSize: number
  /** Multiply `baseSize` by the system's text scale. */
  followSystemTextSize: boolean
  /** Only what the user changed, keyed by role id. A role's own defaults fill in the rest. */
  roles: Record<string, FontRoleSetting>
}

// shared/options/types.ts
export interface ShellOptionsValue {
  appearance: ThemeSelection
  fonts: FontSettings
}
```

- **Only changes are stored.** A role's defaults come from its contribution.
  Storing only the user's changes means a plugin that improves its defaults
  changes what the user sees, unless the user has overridden that role.
  Restore Defaults empties `roles`.
- **Beside `appearance`, not inside it.** The theme's writers (the
  Appearance page and the theme manager's `saveGlobal`) replace `appearance`
  whole, so anything nested in it would be lost.
- **No migration.** The options service merges stored values over the
  defaults, so a file written before fonts existed gets
  `fonts: { baseSize: 13, followSystemTextSize: true, roles: {} }` with no
  version change.
- **One namespace.** A font setting that fails validation sends the whole
  `shell` namespace back to its defaults for the session, as for any
  namespace. Only a hand-edited file can get there.
- **Validation** lives in `registerShellOptions` with the theme checks. It
  checks shape and bounds only. It doesn't check that a role, a contributed
  font or an installed family exists. The options file is read before any
  plugin contributes and before anything lists the fonts, and something
  missing must not block the setting (decision 15).

## Fonts: installed and contributed

### Installed fonts

The page lists the installed families. Chromium's Local Font Access API
(`window.queryLocalFonts()`) is the first choice. It runs in the renderer and
returns each face with its family and style, so the page can also offer only
the weights a family actually has.

**Spike result (phase 3).** On Electron 45 (Chromium 156) `queryLocalFonts()`
works in Tessera's pages, which are secure contexts (`file://` or
`http://localhost`); it is missing on a `data:` page. It needs no user
gesture. Electron asks one permission check, `local-fonts`, and grants it
with the default (no) permission handler. The main-process fallback is
therefore not needed. The Fonts page (phase 4) decides whether to install a
handler that grants `local-fonts` to Tessera's own pages only.

A family that the system only has in one weight is still allowed. The browser
synthesises bold. The page notes when a chosen weight isn't installed.

### Contributed fonts

The built-in `fonts-tessera` plugin contributes five OFL fonts. Each is a
variable-weight `woff2` file where the project publishes one. JetBrains Mono
doesn't, so it ships eight static upright files (100–800). The plugin has no
renderer code: its files sit in a static `renderer/` folder, which the plugin
build copies as it is and the plugin protocol serves. Where each file came
from, with its checksum, is in
[plugins/fonts-tessera/SOURCES.md](../plugins/fonts-tessera/SOURCES.md).

| Id                           | Font                       | Why                                                                                                                           |
| ---------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `fonts-tessera.inter`        | Inter                      | A UI sans with tabular figures                                                                                                |
| `fonts-tessera.source-sans`  | Source Sans 3              | Compact, good for dense registers                                                                                             |
| `fonts-tessera.source-serif` | Source Serif 4             | A serif for those who prefer one for reading or headings                                                                      |
| `fonts-tessera.atkinson`     | Atkinson Hyperlegible Next | Designed for low-vision readers; an accessibility choice. The 2024 "Next" release, which has a variable weight axis (200–800) |
| `fonts-tessera.mono`         | JetBrains Mono             | The bundled monospace, for `code` and for mono figures                                                                        |

Before a font is accepted, check that `font-variant-numeric: tabular-nums`
gives it equal-width digits, because the `register` and `figures` roles depend
on them. A `tnum` feature does it (Inter, Source Serif 4, Atkinson Hyperlegible
Next). So do digits that are tabular by default (Source Sans 3) or a
monospaced font (JetBrains Mono). The plugin can be
disabled. Roles that use its fonts then fall back to the system font.

### Resolving a choice to CSS

```
system                   → FONT_STACK (today's), or MONO_STACK for a monospace role
contributed { id }       → "<id>", FONT_STACK   (or MONO_STACK)
installed  { family }    → "<family>", FONT_STACK (or MONO_STACK)
```

The system stack is always appended, so a missing font falls back quietly
(decision 15). The page marks it as missing.

## Following the system text size

When `followSystemTextSize` is on (the default), the base size used is
`baseSize × systemTextScale`. The system text scale comes from:

- **Windows**: the accessibility "Text size" setting (`TextScaleFactor`,
  100–225 %);
- **GNOME**: `org.gnome.desktop.interface text-scaling-factor`;
- **macOS**: there is no system-wide equivalent, so the scale is 1.

The main process reads the scale before the first window opens, and again when
a Tessera window gains focus (at most every two seconds), since the setting is
changed in the system's settings. Windows is read with `reg query`, and GNOME
with `gsettings get`. Anything that can't be read is 1. A change re-pushes the
snapshot the same way an option change does.

**Double scaling.** If Chromium already applied the factor, applying it again
would double it. Measured in phase 3 on Electron 45 (Chromium 156) under WSLg,
with GNOME's factor at 1.25: `devicePixelRatio` stayed 1 and the root font
size stayed 16 px, with the default, X11 and Wayland back ends. Chromium does
not apply it to web content, so Tessera applies it once. Two checks remain,
which this environment can't run: a full GNOME session, and Windows with Text
size above 100 %.

## How a view asks for a role

Each role becomes an MUI typography variant, defined by the shell and typed
through `@tessera/ui`:

```tsx
import { Typography, TableCell, roleSx } from '@tessera/ui'

<Typography variant="title" component="h2">Accounts</Typography>
<Typography variant="caption">Last reconciled 12 Dec</Typography>
<TableCell sx={{ typography: 'register' }}>…</TableCell>
<Typography variant="body" sx={roleSx('body', { strong: true })}>Household</Typography>
```

- **Variants.** `createShellTheme` defines one variant per contributed role.
  `@tessera/ui` adds the module augmentation for the shell's roles, so
  `variant="register"` type-checks in plugin code. MUI's built-in variants
  become aliases (`h6` → `title`, `subtitle1`/`subtitle2` → `heading`,
  `body1`/`body2` → `body`, `caption`/`overline` → `caption`, `button` →
  `control`). Existing code keeps working, and migrating means renaming
  variants.
- **Components get a role by default.** Most get it through the aliases:
  `MuiButton`, `MuiTab` and `MuiToggleButton` use MUI's `button` (→
  `control`). `MuiDialogTitle` uses `h6` (→ `title`). Inputs, form labels and
  table cells use `body1`/`body2` (→ `body`). Typed text is body text, not
  control text. Three are set directly: `MuiMenuItem` uses `menu`,
  `MuiTableCell` `head` uses `label`, and `MuiTableCell` `body` uses
  `register`, so every data table is register text with tabular figures.
  Chips keep MUI's size unless a view asks for `small`.
- **Elements.** A `Typography` given only a role renders `title` as `h2`,
  `heading` as `h6`, `body` as `p`, and every other role as `span`.
  `heading` is `h6` because MUI's `subtitle1`/`subtitle2` were, so the move to
  roles left every page's outline as it was. Where the outline matters, a
  view gives the level with `component`.
- **`roleSx(role, { strong })`** is the only way to ask for emphasis. It
  returns an `sx` function that reads the role from the theme. An unknown role
  (for example, from a plugin that isn't loaded) resolves to `body`.
- **Reading the values.** `useTheme().typography[role]` gives the resolved
  style. A view that measures text, such as a virtualised register computing
  row height, reads `lineHeight` and `fontSize` from there instead of
  assuming 13 px.

## From option to screen

The fonts travel the same way the theme selection does:

1. **Startup.** The shell reads `shell.appearance` from tier 0, so the user's
   choices are known before any window exists. Contributed roles and fonts
   are collected from the extension registry, as contributed themes are.
2. **The theme snapshot carries them.** `ThemeSnapshot` (and the push event
   that updates it) gains `fonts`: the stored settings, the contributed role
   and font descriptors, and the system text scale.
   `ShellThemeProvider` passes them to
   `createShellTheme(descriptor, mode, { reducedMotion, fonts })`, which
   resolves each role (stored settings over the role's defaults) and builds
   the variants. This is still one place to edit for a change of design.
3. **No flash.** The renderer adds a `FontFace` for each file of each
   contributed font, with `display: block`. This is safe because the window is
   hidden until it is ready. Only the fonts some role uses are fetched. Before
   the window reports ready, the renderer waits for those to load, for at most
   three seconds: a font that can't load shows the system font, and is no
   reason to keep the window hidden.
4. **Apply.** When the user applies the Fonts page, `handle.onDidChange`
   (already bound for the theme in
   [appearanceOptions.ts](../shell/main/theme/appearanceOptions.ts)) pushes a
   new snapshot to every window, and each one rebuilds its MUI theme. A
   contribution that arrives or leaves does the same. Plugin views re-render
   through the shared theme, as they already do for a theme change.

## The Fonts page

A child page of Appearance, built into the renderer like the Appearance page:

```ts
{ id: 'shell.options.appearance.fonts', title: 'Fonts', parent: OPTIONS_CATEGORIES.appearance,
  module: './FontsPage', branch: 'fonts',
  keywords: ['font', 'text', 'size', 'typography', 'scale', 'weight'] }
```

It edits `value.fonts` in the dialog's draft. As with every option page,
nothing applies before Apply or OK. `branch` says which top-level key of the
shell's namespace the page edits. Appearance has `branch: 'appearance'`.

```
┌ Fonts ───────────────────────────────────────────────────────────────┐
│ Text size  [13 ⇅] px   [✓] Follow the system text size                │
│ The system text size is 125%, so text is shown at 16.3 px.            │
│                                                                       │
│ Role       Font                      Size        Weight               │
│ Title      [System             ▾]    [20] px     [Medium 500 ▾]       │
│ Heading    [System             ▾]    [16] px     [Semibold 600 ▾]     │
│ Body       [Inter              ▾]    [16] px     [Regular 400 ▾]      │
│ …                                                                     │
│ Register   [Source Sans 3      ▾]    [16] px     [Regular 400 ▾]      │
│ Code       [JetBrains Mono     ▾]    [15] px     [Regular 400 ▾]      │
│ ── Charts ──────────────────────────────────────────────────────────  │
│ Axis       [System             ▾]    [12] px     [Regular 400 ▾]      │
│                                                                       │
│ Preview                                                               │
│ ┌───────────────────────────────────────────────────────────────────┐ │
│ │ Checking  (title)                                                 │ │
│ │ File  Edit  View  (menu)                                          │ │
│ │ 2026-12-01  Grocer      −84.20   1,204.55   (register)            │ │
│ └───────────────────────────────────────────────────────────────────┘ │
│                                       [Restore Defaults] [Apply]      │
└───────────────────────────────────────────────────────────────────────┘
```

- **Text size** edits `baseSize`, in a number field (9–24 px). The
  follow-system checkbox edits `followSystemTextSize`. When it is on, the
  line below shows the system scale and the result. Every role's pixel size updates with these. This is the "scale
  in one place" control.
- **Size** is shown and entered in pixels at the current base. Entering a
  size stores `pixels / effective base` as the role's ratio, so a later change
  to the base still scales the role. Pixels are shown to a tenth. A size or
  text size out of bounds marks its field and gates Apply and OK.
- **Only changes are stored.** A role keeps only the font, size or weight
  that differs from its defaults. A role set back to its defaults is dropped,
  so it follows them if a later version changes them.
- **Font picker.** An `Autocomplete` with these groups: _System_,
  _Bundled with Tessera_ (fonts from `fonts-tessera`), _From <plugin>_ (other
  contributed fonts), and _Installed_ (searchable). Installed fonts are
  listed when a picker is first opened, because `queryLocalFonts()` reads
  every face. Each family is drawn in its own face. Monospace fonts are
  listed first for monospace roles. A stored contributed font that is missing
  shows as "id (missing)", because its name went with its plugin.
- **Weight** offers the weights the chosen font has: those its files cover
  for a contributed font, those its style names give for an installed one,
  and all nine for the system font. The role's current weight is always
  offered. Weights are labelled by name.
- **Plugin roles** are grouped under the plugin's name after the shell's
  roles. A stored role whose plugin is absent isn't shown, but its settings
  are kept.
- **Preview** renders sample text for each role, styled directly with the
  draft's role styles (`roleStyles`). It is inert, and is one image to a
  screen reader. The window can't preview a change by applying it, for the
  same reason given for the Appearance page's theme preview.
- **Restore Defaults** resets the page's `branch`: Fonts resets `fonts`,
  and Appearance resets `appearance`. Neither resets the other, although
  they share a namespace. A page without a branch still resets its whole
  namespace.
- **Permissions.** Electron grants `local-fonts` by default and Tessera's
  pages are secure contexts, so the shell sets no permission handler for it.
  If one is added later, it must allow `local-fonts` for the shell's pages.

## Migrating existing views

Phase 2 is a sweep over every place that sets a font today. Each is replaced
with a role:

| Today                                                  | Becomes                                         |
| ------------------------------------------------------ | ----------------------------------------------- |
| `variant="h6"`/`"h5"` titles                           | `variant="title"`                               |
| `variant="subtitle1"`/`"subtitle2"`                    | `variant="heading"`                             |
| `variant="body2"`                                      | `variant="body"`                                |
| `variant="caption"`/`"overline"`, `fontSize: '0.75em'` | `variant="caption"` / `typography: 'caption'`   |
| Chip labels at `fontSize: '0.7rem'`                    | `typography: 'small'`                           |
| `fontWeight: 600` for emphasis                         | `roleSx(role, { strong: true })`                |
| `fontVariantNumeric: 'tabular-nums'` on amounts        | `typography: 'figures'`                         |
| Register header and cells                              | `label`, and `register` (`figures` for amounts) |
| `MenuBar` `fontSize`/`fontWeight`                      | the `menu` role (component default)             |
| `fontSize: 12` in Logs and Problems                    | `typography: 'code'`                            |
| `ThemePreview` `fontSize: '0.75rem'`                   | `caption`                                       |
| `test-layout` `SidePanel` inline `fontSize: 13`        | `body`                                          |

Icon sizes (`fontSize="small"`, `fontSize="inherit"` on icons) are not text
and are out of scope. The scanning test ignores them.

Also left alone:

- **Inline `<strong>`, `<em>` and `<code>` in sentences.** These are semantic
  markup inside prose. They aren't font choices, and the browser draws them
  relative to the role around them.
- **`font: 'inherit'`** on a native `<button>` reset. It makes the control
  take the font of the role around it.

## Testing

- **Model.** Validation rejects out-of-range sizes and weights and malformed
  choices. It accepts unknown role ids and fonts. A file written before fonts
  existed gets the defaults. Stored settings combine with a role's defaults
  correctly.
- **Contributions.** Role and font descriptors are validated: prefixes,
  unknown fields, bounds, `woff2` paths inside the plugin folder, and a
  required licence. The first contribution of an id wins. A removed
  contribution falls back without losing the stored choice.
- **Theme.** `createShellTheme` with the defaults produces today's sizes
  (13 px body, and so on). Doubling `baseSize`, or a system scale of 2,
  doubles every role. Each `FontChoice` kind resolves to the expected
  `font-family` with the right stack appended. `strong` follows its formula.
  Roles with `tabularFigures` carry `tabular-nums`. An unknown role resolves
  to `body`.
- **No hard-coded fonts.** A test scans `shell/renderer`, `tessera-ui` and
  `plugins/*/src/renderer`. It fails on `fontFamily`, `fontWeight`,
  `fontStyle`, `fontVariantNumeric`, a `fontSize` style or a non-icon
  `fontSize` prop, a `font` shorthand other than `inherit`, and on MUI's own
  variant names (`h1`–`h6`, `subtitle1`/`subtitle2`, `body1`/`body2`,
  `overline`). The allow-list is `createShellTheme.ts`, `tessera-ui/typography.ts`
  (`roleSx`) and `tessera-ui/Icon.tsx` (the letter drawn for a missing icon,
  sized to the icon). The test is what keeps decision 1 true.
- **Page.** It edits the draft only. Pixel entry stores the right ratio, and
  the pixel sizes follow the base size and the system scale. The picker
  groups system, contributed and installed fonts (installed ones stubbed). A
  missing family is flagged. Plugin roles are grouped under their plugin.
  Restore Defaults resets `fonts` only.
- **Flow.** Applying pushes a snapshot to every window. A system text-scale
  change does the same. The window-ready path waits for contributed fonts to
  load.

## Alternatives considered

- **Keep MUI's variants and only expose their sizes.** `h6` or `body2` says
  how big the text is, not what it is for, and there is no `register` or
  `menu` among them. The user would be configuring "subtitle2" without
  knowing what it is.
- **Store absolute sizes per role.** Scaling would then mean editing every
  role, and the proportions would drift. The page still works in pixels
  (decision 4); only what is stored is a ratio.
- **A fixed role and font list in the shell.** This would be simpler for
  phase 1. But adding a font or a role would then always need a shell
  release, and plugins with unusual views (charts, reports) would fall back
  to hard-coding sizes, which decision 1 forbids. Themes already show that the
  contribution pattern works.
- **Use Electron's zoom for scaling.** It scales layout, icons and spacing as
  well. That is useful, but it isn't a font setting, and it is per web
  contents rather than an option.
- **A `<Text role>` component instead of variants.** It would be cleaner to
  read, but MUI components such as `TableCell`, `MenuItem` and `Button` would
  still need the theme to style them. Variants give one mechanism for both.
- **Let themes set fonts.** This would break theming decision 18 and let a
  colour scheme change layout. Fonts are the user's choice, independent of
  colours.

## Phases

1. **Model, extension points and theme, no UI.** Add the types, the
   `shell.fontRoles` and `shell.fonts` points with validation, the shell's
   role contributions, the `fonts` option, role variants and component
   defaults in `createShellTheme` (theme previews included), `roleSx` and the
   variant typings in `@tessera/ui`, and the fonts in the theme snapshot. Done;
   see [Phase 1 results](#phase-1-results).
2. **Migrate the views.** Apply the sweep in
   [Migrating existing views](#migrating-existing-views) and switch on the
   scanning test. Done; see [Phase 2 results](#phase-2-results).
3. **Bundled fonts and system scale.** Run the spike on listing installed
   fonts and on double scaling. Add the `fonts-tessera` plugin with its five
   `woff2` files, each with its licence id and copyright line, the font-face
   declarations, the window-ready wait, and the system text scale. Confirm
   that each font gives tabular figures and has upstream `woff2` files (see
   [OFL fonts](#ofl-fonts-ship-upstream-files-unchanged)). Done; see
   [Phase 3 results](#phase-3-results).
4. **The Fonts page.** Add the page, the picker, pixel entry, plugin-role
   groups, the preview and Restore Defaults. Done; see
   [Phase 4 results](#phase-4-results).
5. **Licences (separate change).** The licence UI, the declaration
   mechanism and the allow-list test; see [Licences](#licences). Required
   before a release that ships the fonts. Done; see
   [Phase 5 results](#phase-5-results).

## Licences

Licences were done last, in phase 5, because they needed a place in the UI
to be shown: Help ▸ Licences….

- **One mechanism: manifest fields.** Plugins declare their licences in
  their manifest:
  - `license`, `copyright` and `licenseFile`: their own licence.
  - `licenses`: the texts they ship, by SPDX id.
  - `notices`: other people's work they bundle.

  A manifest is read without running the plugin, so a plugin that is
  installed but disabled is still listed. An extension point couldn't do
  that. The shell declares Tessera's own licence and its npm packages' in
  the same shape, in `dist/licenses/shell.json`, written at build time from
  the lock file. Fonts don't carry a licence file of their own: a font names
  the SPDX id of a licence its plugin declares. So `fonts-tessera` declares
  `OFL-1.1` once, and all five fonts refer to it.

- **Tessera's licence is defined, not referenced.** Tessera is under its own
  `LICENSE`, shown whole with its copyright on the first tab. It isn't listed
  as one more item under MIT. The MIT text the libraries refer to is a
  library's copy.
- **Each licence is shown once,** on a tab named by its id. The tab shows the
  licence's text, then a table of every font, plugin and library under it,
  each with its copyright line. A plugin with no licence is on the _None_
  tab.
- **Any declared licence is accepted.** A contribution without one is
  rejected (see [`shell.fonts`](#shellfonts)).
- **Packaging** copies each declared licence file into the packaged app: the
  plugin build copies a plugin's, and `npm run build:licenses` writes the
  shell's into `dist/licenses`, which electron-builder packages.
- **Copyright lines.** Copies of one licence differ in their copyright lines.
  The list shows the text with them taken off the top, and each item shows
  its own. A licence whose terms name their holder (BSD-3-Clause's third
  clause) shows the first package's name in the shared text. Each package's
  own file still ships with it where npm installs it, but not for code the
  renderer build bundles.

### An allow-list test

Tessera is MIT-licensed. A test keeps what Tessera distributes compatible with
that, using an allow-list rather than trying to judge compatibility itself:

- **What it covers.** Everything Tessera ships: the shell's own third-party
  declarations, the built-in plugins, their contributed fonts, and the
  runtime npm dependencies packaged into the app. Development dependencies
  and build tools are not shipped and are excluded. Plugins a user installs
  are not Tessera's to distribute. Their licences are shown, but never
  checked.
- **The list.** A reviewed file in the repo lists the accepted SPDX ids:
  `MIT`, `ISC`, `BSD-2-Clause`, `BSD-3-Clause`, `Apache-2.0`, `0BSD`,
  `CC0-1.0` and `OFL-1.1`. The test fails on any other id, on a missing id,
  or on a declared licence file that doesn't exist.
- **Exceptions.** A named package or font can be allowed with a one-line
  reason, after someone has reviewed it (LGPL is the usual case). GPL and
  AGPL are not on the list, because bundling them would put Tessera's own
  licence in question.
- **Limits.** The test trusts each declaration. It can't detect a wrong one,
  and it isn't legal advice. What it guarantees is that every new licence is
  a deliberate decision, recorded in a reviewed file.
- **Tessera's own licence.** The root `package.json` now has
  `"license": "MIT"`, and the test reads Tessera's licence from there.
- **Where.** The list is
  [license-allow-list.json](../license-allow-list.json). The test is
  [tests/licenses/allowList.test.ts](../tests/licenses/allowList.test.ts).
  "Runtime npm dependencies" means every package the lock file installs for
  production, plus Electron, which npm counts as development-only.

### OFL fonts: ship upstream files unchanged

Some OFL fonts have Reserved Font Names: if the font is modified, it must be
renamed. Subsetting a font, or converting it to `woff2` ourselves, may count
as modifying it. Adobe's Source fonts are a likely case. So `fonts-tessera`
ships the `woff2` files each project publishes, unchanged and not subsetted,
and phase 3 confirmed that each of the five fonts has them.

Phase 3 confirmed it. Adobe reserves the name "Source" for both Source fonts.
All five projects publish `woff2` files, and the plugin ships them
byte-for-byte (checksums in
[SOURCES.md](../plugins/fonts-tessera/SOURCES.md)).

The OFL also asks every copy of the font to carry its copyright notice and the
licence. So each project's licence file already sits beside the fonts in
`plugins/fonts-tessera/renderer/fonts/licenses/`. Those files are excluded
from Prettier so they stay exactly as published. The plugin's manifest
declares `OFL-1.1` once, with Inter's file as its text. Each font's copyright
line comes from its descriptor.

## Phase 1 results

The model, the extension points and the theme are in place. There is no UI
yet, and no view has been migrated.

| Piece                                                                                                       | Where                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Types and the extension point ids (`FontRoleDescriptor`, `FontDescriptor`, `FontSettings`, `FontsSnapshot`) | [tessera-types/fonts.ts](../tessera-types/fonts.ts)                                                                      |
| The shell's roles, the bounds, and validation of the user's settings                                        | [shared/fonts/roles.ts](../shared/fonts/roles.ts)                                                                        |
| Validation of `shell.fontRoles` and `shell.fonts` contributions                                             | [shared/fonts/resolveFonts.ts](../shared/fonts/resolveFonts.ts)                                                          |
| From settings, roles and fonts to one CSS style per role                                                    | [shared/fonts/roleStyles.ts](../shared/fonts/roleStyles.ts)                                                              |
| The service that collects contributions and holds the user's choices                                        | [core/fonts/FontService.ts](../core/fonts/FontService.ts)                                                                |
| The shell's role contributions                                                                              | [shell/main/fonts/registerFontRoles.ts](../shell/main/fonts/registerFontRoles.ts)                                        |
| The `fonts` option and its binding to the service                                                           | [shared/options/types.ts](../shared/options/types.ts), [appearanceOptions.ts](../shell/main/theme/appearanceOptions.ts)  |
| Fonts in the theme snapshot, re-published to every window on change                                         | [registerTheme.ts](../shell/main/theme/registerTheme.ts)                                                                 |
| Role variants, aliases and component defaults                                                               | [createShellTheme.ts](../shell/renderer/theme/createShellTheme.ts)                                                       |
| `roleSx`, `strongWeight` and the variant typings (`@tessera/ui` 1.3.0)                                      | [tessera-ui/typography.ts](../tessera-ui/typography.ts)                                                                  |
| The window's fonts for theme previews                                                                       | [fontsContext.ts](../shell/renderer/theme/fontsContext.ts), [ThemePreview.tsx](../shell/renderer/theme/ThemePreview.tsx) |

**Visible changes.** MUI variants that had different sizes now share one
role, so a few things change size with the defaults:

| Before                                                                                        | After                   |
| --------------------------------------------------------------------------------------------- | ----------------------- |
| `body1` at 14.9 px: `Typography` with no variant, list items, menu items, inputs, form labels | 13 px (`body`, `menu`)  |
| `subtitle1` at 14.9 px / 400, `subtitle2` at 13 px / 500                                      | 13 px / 600 (`heading`) |
| `h5` at 22.3 px / 400 (two views)                                                             | 18.6 px / 500 (`title`) |

Everything else (`body2`, `h6`, `caption`, `overline`, buttons, tabs, table
cells) keeps its size and weight.

**Notes for the next phases.**

- The text scale in the snapshot is always 1 until phase 3 reads the system
  setting.
- A contributed font resolves to its `@font-face` name. Until phase 3 declares
  those faces, a role set to one shows the system font.
- `@tessera/ui` went from 1.2.0 to 1.3.0 for `roleSx`, `strongWeight` and the
  role variants.
- Tests: [tests/shared/fontRoles.test.ts](../tests/shared/fontRoles.test.ts),
  [tests/main/fonts.test.ts](../tests/main/fonts.test.ts) and
  [tests/renderer/fontRolesTheme.test.tsx](../tests/renderer/fontRolesTheme.test.tsx).

## Phase 2 results

Every view in the shell and the bundled plugins now names a role. The
scanning test,
[tests/shared/fontRolesInViews.test.ts](../tests/shared/fontRolesInViews.test.ts),
keeps it that way.

- **Variants renamed** in 36 files: `body2` → `body` (94 uses), `subtitle1`
  and `subtitle2` → `heading`, `h4`–`h6` → `title`, and `overline` → `label`
  (the series dialog's two field-group headings).
- **Headline figures.** The summary tiles in the register, the recurring view
  and the upcoming panel, and the reconcile panel's difference, were
  `subtitle1` numbers. They are now the strong form of `figures`. `Balance`
  (accounts), `Amount` (exchange, recurring) and `Totals` take the `figures`
  role, and a `strong` prop for these tiles, because an inner amount would
  otherwise reset the tile's weight.
- **The register.** Unaccepted statement rows are strong `register` text,
  with strong `figures` for their amounts. On a statement line, only the cells
  that differ from the transaction are strong. The `↳` marker is `small`.
- **Data tables.** `MuiTableCell` `body` now defaults to `register`, so every
  table gets tabular figures without asking. With the defaults, `register`
  looks the same as `body`.
- **Smaller pieces.** The menu bar uses `menu`. The Logs and Problems details
  use `code`, which brings the system monospace stack instead of the
  browser's default. Chip labels use `small`, secondary spans use `caption`,
  and bold tree and list rows use strong `body`.
- **`roleSx` returns a style function**, so it can sit in an `sx` array next
  to a view's own styles: `sx={[roleSx('figures', { strong }), { color }]}`.

**Visible changes with the defaults.**

| Where                                           | Before                      | After                      |
| ----------------------------------------------- | --------------------------- | -------------------------- |
| Summary tiles and the reconcile difference      | 13 px / 600 (after phase 1) | 13 px / 600, tabular       |
| Chip labels in the navigator and recurring view | 11.2 px                     | 10 px (`small`)            |
| Secondary spans (`avail.`, frequencies)         | 0.75 em of their row        | 11.1 px (`caption`)        |
| The series dialog's field-group headings        | small capitals              | 13 px / 500, as written    |
| The import history's file names                 | 500                         | 600 (strong `body`)        |
| Logs and Problems details                       | the browser's monospace     | the system monospace stack |

## Phase 3 results

| Piece                                                                    | Where                                                                                                                                                                                              |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The bundled fonts, their sources and licences                            | [plugins/fonts-tessera](../plugins/fonts-tessera) ([SOURCES.md](../plugins/fonts-tessera/SOURCES.md))                                                                                              |
| Files served for a plugin without renderer code (its static `renderer/`) | [pluginFilesRoot.ts](../shell/main/plugins/pluginFilesRoot.ts), [pluginProtocol.ts](../shell/main/plugins/pluginProtocol.ts) (`font/woff2`)                                                        |
| Each font file's URL in the snapshot (`ResolvedFont`)                    | [resolveFonts.ts](../shared/fonts/resolveFonts.ts), [FontService.ts](../core/fonts/FontService.ts)                                                                                                 |
| The system text scale                                                    | [systemTextScale.ts](../shell/main/fonts/systemTextScale.ts), `FontService.setTextScale`                                                                                                           |
| Declaring contributed faces and waiting for those in use                 | [contributedFonts.ts](../shell/renderer/theme/contributedFonts.ts), [ShellThemeProvider.tsx](../shell/renderer/theme/ShellThemeProvider.tsx), [WindowReady.tsx](../shell/renderer/WindowReady.tsx) |

**Spikes.** Installed fonts can be listed with `queryLocalFonts()`, and the
main-process fallback is not needed (see [Installed fonts](#installed-fonts)).
Chromium doesn't apply GNOME's text scaling to web content under WSLg (see
[Following the system text size](#following-the-system-text-size)). A full
GNOME session and Windows are still to be checked.

**Changes from the design.**

- Atkinson Hyperlegible became **Atkinson Hyperlegible Next**, the 2024
  release with a variable weight axis. The original has only regular and
  bold.
- JetBrains Mono ships **eight static files**, because no variable `woff2` is
  published.
- The test for figures is **equal-width digits** with `tabular-nums`, not a
  `tnum` feature. Source Sans 3 has none, because its digits are tabular by
  default.
- Faces are declared with the **CSS Font Loading API** rather than
  `@font-face` rules, because it gives a promise to wait on.
- `WindowReady` now reports **once**, even if the fonts change after the
  window is shown.

**Tests.**
[tests/main/systemFonts.test.ts](../tests/main/systemFonts.test.ts) covers the
text scale, plugin files, and the bundled plugin's descriptors, files and
licences.
[tests/renderer/contributedFonts.test.tsx](../tests/renderer/contributedFonts.test.tsx)
covers declaring, loading, the timeout and readiness. A `WindowReady` case
waits for fonts. The end-to-end test
[e2e/fonts.spec.ts](../e2e/fonts.spec.ts) starts the built app with body text
set to Inter. It checks that the face loaded and that text is drawn in it.

## Phase 4 results

| Piece                                              | Where                                                                                                                                                                                           |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The page                                           | [FontsPage.tsx](../shell/renderer/options/FontsPage.tsx), registered in [registerOptions.ts](../shell/main/options/registerOptions.ts) and [builtIns.ts](../shell/renderer/options/builtIns.ts) |
| Weights, installed families, pixels and ratios     | [fontChoices.ts](../shell/renderer/options/fontChoices.ts)                                                                                                                                      |
| A page that edits one branch of a shared namespace | `branch` in [options.ts](../tessera-types/options.ts), [resolveOptionPages.ts](../shared/options/resolveOptionPages.ts), [OptionsDialog.tsx](../shell/renderer/options/OptionsDialog.tsx)       |

**Changes from the design.**

- **Page branches.** Appearance and Fonts share the shell's namespace.
  Restore Defaults reset the whole namespace, so each page would have reset
  the other. Option pages can now name a `branch`. Restore Defaults resets
  that branch only, and is offered only when that branch differs from its
  defaults. Plugins can use `branch` too.
- The text size is a **number field with spin buttons**, not separate −/+
  buttons.
- Contributed fonts from plugins other than `fonts-tessera` are grouped
  **by plugin** (_From Ledger_), not mixed in with the bundled fonts.
- A missing font shows its **id**, without a separate warning.
- The preview uses the **role styles directly**, not a nested theme.
- `roleStyles.ts` exports `fontRoleDescriptors`, so the page lists the same
  roles the theme does.
- The page is on the scanning test's allow-list, because it draws each font
  in its own face.

**Tests.**
[tests/renderer/fontChoices.test.ts](../tests/renderer/fontChoices.test.ts)
covers weights, style names, installed families, storing only changes,
ratios and number parsing.
[tests/renderer/fontsPage.test.tsx](../tests/renderer/fontsPage.test.tsx)
covers the text size, the system scale line, plugin role groups, pixel entry
and its bounds, the picker's groups and faces, weights per font, a missing
font, no Local Font Access, and the preview. The options dialog tests check
that Fonts and Appearance each restore only their own branch, that an
out-of-bounds text size gates Apply, and that a keyword search finds the
page. [tests/shared/optionPages.test.ts](../tests/shared/optionPages.test.ts)
validates `branch`.

## Phase 5 results

| Piece                                                      | Where                                                                                                                                                       |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The declaration types and the manifest fields              | [licenses.ts](../tessera-types/licenses.ts), [manifest.ts](../shared/plugins/manifest.ts), [declarations.ts](../shared/licenses/declarations.ts)            |
| The shell's declarations, written at build time            | [collect.ts](../scripts/licenses/collect.ts), [collect-licenses.mts](../scripts/collect-licenses.mts) (`npm run build:licenses`, part of `build` and `dev`) |
| A plugin's declared texts copied into its build            | [build-plugins.mts](../scripts/build-plugins.mts)                                                                                                           |
| Grouping by licence                                        | [list.ts](../shared/licenses/list.ts)                                                                                                                       |
| Help ▸ Licences…: menu, command, IPC, reading texts safely | [registerLicenses.ts](../shell/main/licenses/registerLicenses.ts)                                                                                           |
| The dialog                                                 | [LicensesDialog.tsx](../shell/renderer/dialogs/LicensesDialog.tsx)                                                                                          |
| The allow-list and its test                                | [license-allow-list.json](../license-allow-list.json), [allowList.test.ts](../tests/licenses/allowList.test.ts)                                             |

**What ships today.** 128 distinct npm packages, Electron included: 120 MIT,
5 ISC and 3 BSD-3-Clause. The lock file has 131 entries, because some
packages are installed in more than one place. Then there are the five
OFL-1.1 fonts. Everything is on the allow-list, and there are no exceptions.

**Decisions made in this phase.**

- **Manifest fields, not an extension point**, so disabled plugins are
  listed too. See [Licences](#licences).
- **A bundled plugin is part of Tessera.** It isn't listed as an item of its
  own, but its texts, notices and fonts are. A plugin the user installs is
  listed under its `license`, or under _No licence declared_.
- **The list is Help ▸ Licences…**, in a group of its own just above About
  Tessera, which stays last on the menu. It isn't inside About, which is
  still a native message box.
- **Tabs, not one long list:** the Tessera tab, then one per licence id,
  then _None_. Each licence tab has a table with columns Name, Version, Kind
  and Copyright.
- **A text is read only from inside its plugin's folder, and only up to
  256 KB.** A text that can't be read is left out and logged; the items are
  still listed.
- The npm list is a **superset** of what is bundled. Every production
  package in the lock file is listed, even if a build tree-shakes it away
  (`@babel/*`, through `@emotion/react`).

**Not covered.** Chromium's own notices: electron-builder ships
`LICENSES.chromium.html` beside the app, and the list doesn't repeat it.
Plugins a user installs are listed but never checked against the allow-list.

**Tests.** [tests/shared/licenses.test.ts](../tests/shared/licenses.test.ts)
covers splitting copyright lines, checking declarations and manifests, and
grouping. [tests/scripts/licenses.test.ts](../tests/scripts/licenses.test.ts)
covers collecting the shell's packages. [tests/main/licenses.test.ts](../tests/main/licenses.test.ts)
covers reading texts (containment, size, missing), the shell's declarations,
and the menu, command and list.
[tests/renderer/licensesDialog.test.tsx](../tests/renderer/licensesDialog.test.tsx)
covers the dialog. The plugin build tests copy a declared text, and fail on a
missing one. [e2e/licenses.spec.ts](../e2e/licenses.spec.ts) opens the list
in the built app.
