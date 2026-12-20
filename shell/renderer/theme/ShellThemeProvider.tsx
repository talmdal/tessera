// shell/renderer/theme/ShellThemeProvider.tsx
import { CssBaseline, ThemeProvider, useMediaQuery } from '@mui/material'
import { ReactNode, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { TesseraBridge, ThemeSnapshot, ThemeState } from '@tessera/types'
import { themeOf } from '../../../shared/theme/tokens'
import { THEME_CHANGED, THEME_GET } from '../../../shared/theme/types'
import { ThemeStateContext } from '../../../tessera-ui/internal'
import { createRemoteState } from '../state/remoteState'
import { createShellTheme } from './createShellTheme'
import { usedContributedFonts } from '../../../shared/fonts/roleStyles'
import { type FontFaceRegistry, createFontFaceRegistry } from './contributedFonts'
import { FontsContext, FontsReadyContext } from './fontsContext'

/**
 * This window's full theme state: which theme, light or dark, and whether it is overridden here. (Plugins get
 * the narrower `useThemeState` from `@tessera/ui`, which reads the same context.)
 */
export function useWindowTheme(): ThemeState {
  const state = useContext(ThemeStateContext)
  if (!state) throw new Error('This hook must be used inside <ShellThemeProvider>')
  return state
}

/**
 * Applies this window's theme to everything below it: a MUI theme for its
 * theme and mode, and a baseline (page colours, and the `color-scheme` that
 * styles native controls and scrollbars).
 *
 * The main process decides the theme. `initial` is what it already knew when
 * the page was created, so the first render is already themed; the current
 * value is fetched anyway, and changes follow as events. Events for other
 * windows are ignored. With no `initial` nothing is drawn until the first
 * answer arrives, rather than drawing in the wrong colours and correcting.
 */
export function ShellThemeProvider({
  bridge,
  initial,
  fontFaces,
  children
}: {
  bridge: Pick<TesseraBridge, 'invoke' | 'on'>
  initial?: ThemeSnapshot
  /** Where contributed fonts are declared; the page's own by default. Tests pass a fake. */
  fontFaces?: FontFaceRegistry
  children: ReactNode
}) {
  const [remote] = useState(() =>
    createRemoteState<ThemeSnapshot | undefined, ThemeSnapshot>(bridge, {
      initial,
      load: THEME_GET,
      event: THEME_CHANGED,
      apply: (current, next) =>
        current === undefined || next.state.windowId === current.state.windowId ? next : current
    })
  )
  const snapshot = useSyncExternalStore(remote.subscribe, remote.getSnapshot)

  // Follows the system's "show animations" setting, live
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  const descriptor = snapshot && themeOf(snapshot.state, snapshot.themes)
  // Rebuilt only when what it is built from changes, so unrelated re-renders keep the same theme object.
  const fonts = snapshot?.fonts

  // Contributed fonts are declared to the page, and the window is ready to be seen once those its roles use have
  // loaded. Only the first time matters (the window is hidden until then); later changes just swap the faces.
  const [faces] = useState(() => fontFaces ?? createFontFaceRegistry())
  const [fontsReady, setFontsReady] = useState(false)
  const facesKey = JSON.stringify([fonts?.fonts ?? [], usedContributedFonts(fonts)])
  useEffect(() => {
    if (!snapshot) return
    let current = true
    faces.sync(fonts?.fonts ?? [])
    void faces.load(usedContributedFonts(fonts)).then(() => {
      if (current) setFontsReady(true)
    })
    return () => {
      current = false
    }
  }, [facesKey, snapshot === undefined])
  const key = snapshot && JSON.stringify([descriptor, snapshot.state.mode, reducedMotion, fonts])
  const muiTheme = useMemo(
    () => snapshot && descriptor && createShellTheme(descriptor, snapshot.state.mode, { reducedMotion, fonts }),
    [key]
  )

  if (!snapshot || !muiTheme) return null

  return (
    <ThemeStateContext.Provider value={snapshot.state}>
      <FontsContext.Provider value={fonts}>
        <FontsReadyContext.Provider value={fontsReady}>
          <ThemeProvider theme={muiTheme}>
            <CssBaseline enableColorScheme />
            {children}
          </ThemeProvider>
        </FontsReadyContext.Provider>
      </FontsContext.Provider>
    </ThemeStateContext.Provider>
  )
}
