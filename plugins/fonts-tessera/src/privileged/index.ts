// The fonts bundled with Tessera, contributed to `shell.fonts` like any plugin's. The files are the upstream
// projects' own woff2 files, unchanged and not subsetted (some reserve their names for unmodified copies); see
// ../../SOURCES.md and docs/font-roles-design.md. The plugin can be disabled: roles using its fonts fall back to
// the system font, and keep the choice.
import { FONTS_EXTENSION_POINT, type FontDescriptor, type PluginContext } from '@tessera/types'

const OFL = 'OFL-1.1'

/** The OFL asks each copy to carry its copyright line; the licence files sit beside the fonts in renderer/fonts/licenses. */
export const TESSERA_FONTS: FontDescriptor[] = [
  {
    id: 'fonts-tessera.inter',
    family: 'Inter',
    files: [{ path: 'fonts/InterVariable.woff2', weight: [100, 900] }],
    license: OFL,
    copyright: 'Copyright (c) 2016 The Inter Project Authors (https://github.com/rsms/inter)'
  },
  {
    id: 'fonts-tessera.source-sans',
    family: 'Source Sans 3',
    files: [{ path: 'fonts/SourceSans3VF-Upright.ttf.woff2', weight: [200, 900] }],
    license: OFL,
    copyright: "Copyright 2010-2022 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'"
  },
  {
    id: 'fonts-tessera.source-serif',
    family: 'Source Serif 4',
    files: [{ path: 'fonts/SourceSerif4Variable-Roman.ttf.woff2', weight: [200, 900] }],
    license: OFL,
    copyright: "Copyright 2014-2023 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'"
  },
  {
    id: 'fonts-tessera.atkinson',
    family: 'Atkinson Hyperlegible Next',
    files: [{ path: 'fonts/AtkinsonHyperlegibleNext[wght].woff2', weight: [200, 800] }],
    license: OFL,
    copyright:
      'Copyright 2020-2024 The Atkinson Hyperlegible Next Project Authors (https://github.com/googlefonts/atkinson-hyperlegible-next)'
  },
  {
    id: 'fonts-tessera.mono',
    family: 'JetBrains Mono',
    monospace: true,
    // No variable woff2 upstream, so one static file per weight.
    files: (
      [
        ['Thin', 100],
        ['ExtraLight', 200],
        ['Light', 300],
        ['Regular', 400],
        ['Medium', 500],
        ['SemiBold', 600],
        ['Bold', 700],
        ['ExtraBold', 800]
      ] as const
    ).map(([name, weight]) => ({ path: `fonts/JetBrainsMono-${name}.woff2`, weight })),
    license: OFL,
    copyright: 'Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono)'
  }
]

export function activate(context: PluginContext) {
  for (const font of TESSERA_FONTS) {
    context.subscriptions.push(context.extensions.contribute(context.pluginId, FONTS_EXTENSION_POINT, font.id, font))
  }
}
