// shell/renderer/WindowReady.tsx
import { useEffect, useRef } from 'react'
import type { TesseraBridge } from '@tessera/types'
import { createRendererLogger } from '@tessera/types'
import { WINDOW_READY } from '../../shared/shellEvents'
import { useLayout } from './state/ShellState'
import { useFontsReady } from './theme/fontsContext'

const log = createRendererLogger('renderer.window')

/**
 * Tells the main process, once, that this window's first frame is ready to be
 * seen, so it can show the window it created hidden. Ready means its layout has
 * arrived (so the frame is the right shape), the contributed fonts its roles
 * use have loaded (or given up), and a frame with both has been painted. The
 * theme is already applied by then: nothing renders without it.
 */
export function WindowReady({ bridge }: { bridge: Pick<TesseraBridge, 'invoke'> }) {
  const loaded = useLayout().windowId !== -1
  const fontsReady = useFontsReady()
  const reported = useRef(false)

  useEffect(() => {
    if (!loaded || !fontsReady || reported.current) return

    // The effect runs after the DOM is updated but before it is painted; wait for the paint.
    let cancelled = false
    const signal = () => {
      if (cancelled) return
      reported.current = true
      bridge.invoke(WINDOW_READY).catch(err => log.error('[window] Could not report ready', err))
    }
    const frame =
      typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame(() => requestAnimationFrame(signal))
        : undefined
    const timer = frame === undefined ? setTimeout(signal, 0) : undefined

    return () => {
      cancelled = true
      if (frame !== undefined) cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [loaded, fontsReady, bridge])

  return null
}
