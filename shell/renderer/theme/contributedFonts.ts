// shell/renderer/theme/contributedFonts.ts
//
// Declares the contributed fonts (`shell.fonts`) to the page through the CSS Font Loading API, under their ids, so
// a role's `font-family: "fonts-tessera.inter", …` finds them and a copy installed on the system is never used by
// mistake. A face is only fetched when something uses it; a window waits for the ones its roles use before it is
// shown. See docs/font-roles-design.md, "From option to screen".
import type { ResolvedFont } from '@tessera/types'

/** How long a window waits for its fonts before it is shown anyway, in the system font. */
export const FONT_LOAD_TIMEOUT_MS = 3000

/** The parts of the CSS Font Loading API this needs. Absent in a test DOM. */
export interface FontEnvironment {
  fonts: Pick<FontFaceSet, 'add' | 'delete'>
  createFace(family: string, source: string, descriptors: FontFaceDescriptors): FontFace
}

export function browserFontEnvironment(): FontEnvironment | undefined {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) return undefined
  return {
    fonts: document.fonts,
    createFace: (family, source, descriptors) => new FontFace(family, source, descriptors)
  }
}

const weightOf = (weight: number | [number, number]) => (Array.isArray(weight) ? weight.join(' ') : String(weight))

const keyOf = (font: ResolvedFont, file: ResolvedFont['files'][number]) =>
  JSON.stringify([font.id, file.url, weightOf(file.weight)])

/**
 * Keeps the page's contributed faces in step with the snapshot: adds new ones, removes those whose plugin went
 * away. One registry per window.
 */
export function createFontFaceRegistry(environment: FontEnvironment | undefined = browserFontEnvironment()) {
  const faces = new Map<string, { fontId: string; face: FontFace }>()

  return {
    sync(fonts: readonly ResolvedFont[]) {
      if (!environment) return
      const wanted = new Map<string, { font: ResolvedFont; file: ResolvedFont['files'][number] }>()
      for (const font of fonts) for (const file of font.files) wanted.set(keyOf(font, file), { font, file })

      for (const [key, { face }] of faces) {
        if (wanted.has(key)) continue
        environment.fonts.delete(face)
        faces.delete(key)
      }
      for (const [key, { font, file }] of wanted) {
        if (faces.has(key)) continue
        // `block`: the window is hidden until its fonts load, so there is no flash of the fallback to avoid.
        const face = environment.createFace(font.id, `url(${JSON.stringify(file.url)}) format("woff2")`, {
          weight: weightOf(file.weight),
          style: 'normal',
          display: 'block'
        })
        environment.fonts.add(face)
        faces.set(key, { fontId: font.id, face })
      }
    },

    /**
     * Resolves once every face of the given fonts has loaded or failed, or after `timeoutMs`, whichever is first.
     * Never rejects: a font that can't load shows the system font, which is no reason to keep a window hidden.
     */
    async load(fontIds: readonly string[], timeoutMs = FONT_LOAD_TIMEOUT_MS): Promise<void> {
      const wanted = new Set(fontIds)
      const loading = [...faces.values()]
        .filter(({ fontId }) => wanted.has(fontId))
        .map(({ face }) =>
          face.load().then(
            () => undefined,
            () => undefined
          )
        )
      if (loading.length === 0) return
      let timer: ReturnType<typeof setTimeout> | undefined
      await Promise.race([
        Promise.all(loading),
        new Promise<void>(resolve => {
          timer = setTimeout(resolve, timeoutMs)
        })
      ])
      clearTimeout(timer)
    }
  }
}

export type FontFaceRegistry = ReturnType<typeof createFontFaceRegistry>
