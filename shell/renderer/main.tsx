// shell/renderer/main.tsx — renderer composition root.
import { createRoot } from 'react-dom/client'
import type { ShellBridge } from '../../shared/ipc'
import App from './App'
import { DialogHost } from './dialogs/DialogHost'
import { IconsProvider } from './icons/IconsProvider'
import { BarItemsProvider, createIpcBarItemSource } from './layout/BarItemsProvider'
import { MenuBarProvider, createIpcMenuBarSource } from './menus/MenuBarProvider'
import { OptionsDialog } from './options/OptionsDialog'
import { reportWindowErrors } from './problems/reportWindowErrors'
import { ShellStateProvider } from './state/ShellState'
import { ShellThemeProvider } from './theme/ShellThemeProvider'
import { createFederationViewLoader } from './views/federationViewLoader'
import { createIpcViewSource } from './views/ipcViewSource'
import { ViewsProvider } from './views/ViewsProvider'
import { WindowReady } from './WindowReady'

const bridge = window.api as ShellBridge
const source = createIpcViewSource(window.api)
const barItems = createIpcBarItemSource(window.api)
const menuBar = createIpcMenuBarSource(window.api)
const loader = createFederationViewLoader()

// Before anything renders, so an error in the first render (a plugin's view, say) is reported too
reportWindowErrors(window, bridge)

const root = createRoot(document.getElementById('root')!)
// Nothing is drawn until the window's theme is known; the main process keeps the window hidden until then.
root.render(
  <ShellThemeProvider bridge={bridge} initial={bridge.initialTheme}>
    <ShellStateProvider bridge={window.api}>
      <IconsProvider bridge={window.api}>
        <ViewsProvider source={source} loader={loader}>
          <BarItemsProvider source={barItems}>
            <MenuBarProvider source={menuBar}>
              <App />
              <WindowReady bridge={window.api} />
              <OptionsDialog bridge={window.api} loader={loader} />
              <DialogHost bridge={window.api} loader={loader} />
            </MenuBarProvider>
          </BarItemsProvider>
        </ViewsProvider>
      </IconsProvider>
    </ShellStateProvider>
  </ShellThemeProvider>
)
