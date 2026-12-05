import { ReactNode, createContext, useContext, useEffect, useState } from 'react'
import type { MenuBarSnapshot } from '../../../shared/menus/types'
import type { TesseraBridge } from '../../../shared/ipc'
import { MENU_BAR_CHANGED, MENU_BAR_LIST } from '../../../shared/menus/types'
import { createRendererLogger } from '@tessera/types'

const log = createRendererLogger('renderer.menus')

export interface MenuBarSource {
  get(): Promise<MenuBarSnapshot>
  onDidChange(listener: () => void): () => void
}

export function createIpcMenuBarSource(bridge: Pick<TesseraBridge, 'invoke' | 'on'>): MenuBarSource {
  return {
    get: () => bridge.invoke<MenuBarSnapshot>(MENU_BAR_LIST),
    onDidChange: listener => bridge.on(MENU_BAR_CHANGED, listener)
  }
}

const MenuBarContext = createContext<MenuBarSnapshot | null>(null)

/** Loads the current menus and keeps their structure and command state in sync. */
export function MenuBarProvider({ source, children }: { source: MenuBarSource; children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<MenuBarSnapshot>({ menus: [], enabledCommands: {} })

  useEffect(() => {
    let live = true
    let latest = 0

    const load = () => {
      const request = ++latest
      source.get().then(
        next => {
          if (live && request === latest) setSnapshot(next)
        },
        error => log.error('[menus] Could not load the menu bar', error)
      )
    }

    const stopListening = source.onDidChange(load)
    load()
    return () => {
      live = false
      stopListening()
    }
  }, [source])

  return <MenuBarContext.Provider value={snapshot}>{children}</MenuBarContext.Provider>
}

export function useMenuBar(): MenuBarSnapshot {
  const snapshot = useContext(MenuBarContext)
  if (!snapshot) throw new Error('The menu bar must be used inside <MenuBarProvider>')
  return snapshot
}
