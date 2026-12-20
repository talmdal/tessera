// shell/renderer/theme/fontsContext.ts
import { createContext, useContext } from 'react'
import type { FontsSnapshot } from '@tessera/types'

/** This window's font roles and the user's choices for them. Provided by `ShellThemeProvider`. */
export const FontsContext = createContext<FontsSnapshot | undefined>(undefined)

/**
 * The fonts this window uses, for something that builds a theme of its own, such as a theme preview, so it
 * shows the user's fonts. Undefined outside the provider, which means the defaults.
 */
export const useWindowFonts = () => useContext(FontsContext)

/**
 * Whether the contributed fonts this window's roles use have loaded (or given up), so the window can be shown in
 * them. True outside the provider: nothing to wait for.
 */
export const FontsReadyContext = createContext(true)

export const useFontsReady = () => useContext(FontsReadyContext)
