// shell/main/app.ts — composition root: wires core to Electron and file-system adapters.
import { app, BrowserWindow, dialog, Menu, nativeImage, nativeTheme, screen, shell as electronShell } from 'electron'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import type { AppState } from '@tessera/types'
import { DialogService } from '../../core/dialogs/DialogService'
import { createPluginContext, createPluginRuntime } from '../../core/plugins/PluginContext'
import { ProblemLog, recordingLogger } from '../../core/problems/ProblemLog'
import { configureLogManager, flushLogManager, getLogger } from './logging/LogManager'
import { registerLogging } from './logging/registerLogging'
import { registerLicenses } from './licenses/registerLicenses'
import { registerProblems } from './problems/registerProblems'
import { PluginManager } from '../../core/plugins/PluginManager'
import { LayoutService } from '../../core/layout/LayoutService'
import { OptionsService } from '../../core/options/OptionsService'
import { FontService } from '../../core/fonts/FontService'
import { ThemeService } from '../../core/theme/ThemeService'
import { PRIMARY_WINDOW_KEY } from '../../shared/layout/types'
import { SHELL_CONTRIBUTOR_ID } from '../../shared/plugins/manifest'
import { registerCommandsIpc } from './commands/commandsIpc'
import { forwardEventsToWindows } from './events/forwardEvents'
import { registerShellEvents } from './events/shellEvents'
import { loadBootstrapConfig, saveBootstrapConfig, toPluginSelection } from './bootstrap/bootstrapConfig'
import { createElectronFiles } from './dialogs/electronFiles'
import { createElectronPrompts } from './dialogs/electronPrompts'
import { registerDialogs } from './dialogs/registerDialogs'
import { bindRouterToElectron } from './ipc/bindRouter'
import { createAppStatePersistence } from './layout/appStatePersistence'
import { LayoutHost, registerLayout } from './layout/registerLayout'
import { installQuitHandling } from './lifecycle/quit'
import { CLOSING_NOTICE_DELAY_MS, openClosingNotice } from './lifecycle/closingNotice'
import { osShutdownSources } from './lifecycle/systemShutdown'
import { registerCoreMenus } from './menus/coreMenus'
import { registerMenuBarIpc } from './menus/menuBarIpc'
import { FsPluginSource } from './plugins/FsPluginSource'
import { registerPluginManagement } from './plugins/registerPluginManagement'
import { createJsonOptionsStore } from './options/JsonOptionsStore'
import { registerOptions } from './options/registerOptions'
import { registerFontRoles } from './fonts/registerFontRoles'
import { readSystemTextScale } from './fonts/systemTextScale'
import { pluginFilesRoot } from './plugins/pluginFilesRoot'
import { createElectronThemePort } from './theme/electronTheme'
import {
  bindAppearanceToTheme,
  bindFontsToService,
  createThemeOptionsPersistence,
  importLegacyThemeSelection,
  registerShellOptions
} from './theme/appearanceOptions'
import { registerInitialTheme } from './theme/initialTheme'
import { ThemeHost, registerTheme } from './theme/registerTheme'
import { handlePluginProtocol, pluginUrl, registerPluginSchemePrivileges } from './plugins/pluginProtocol'
import { registerViewsIpc } from './views/viewsIpc'
import { createWindowReveal, registerWindowReady } from './window/windowReveal'
import { createWindowStateGroup, createWindowStateStore, restoreWindowState } from './window/windowState'
import { loadRendererPage, shouldLoadBuiltRenderer } from './window/loadRendererPage'
import { windowBackground } from '../../shared/theme/tokens'
import { LINUX_DESKTOP_FILENAME } from '../../shared/applicationIdentity'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function getWindowIcon(): string | undefined {
  switch (process.platform) {
    case 'linux':
      return path.join(__dirname, 'branding', 'linux', '256x256.png')
    case 'win32':
      return path.join(__dirname, 'branding', 'windows', 'tessera.ico')
    case 'darwin':
      return path.join(__dirname, 'branding', 'macos', 'tessera.icns')
    default:
      return undefined
  }
}

const windowIcon = getWindowIcon()
const windowNativeIcon = windowIcon ? nativeImage.createFromPath(windowIcon) : undefined
const usableWindowIcon = windowNativeIcon && !windowNativeIcon.isEmpty() ? windowNativeIcon : undefined
app.setName('Tessera')
if (process.platform === 'linux') app.setDesktopName(LINUX_DESKTOP_FILENAME)
const logDirectory = path.join(app.getPath('userData'), 'logs')
configureLogManager(logDirectory)

// Every warning and error the shell and its plugins log is also kept for the user: the status bar counts them
// and Help ▸ Show Problems… lists them. Otherwise a plugin that failed to load just looks like a missing feature.
const problems = new ProblemLog()
const log = recordingLogger(getLogger('shell'), problems)

// Tier-0 options, beside the bootstrap file and read the same way: before anything activates, so the shell can
// read its own choices early and every plugin can have options, including the storage backends and app-state
// that sit below any plugin-provided service. See docs/options-framework-design.md.
const options = new OptionsService(createJsonOptionsStore(app.getPath('userData'), log), { log })
// The shell's own namespace, `appearance` first: the theme is known before plugins, windows, anything.
const shellOptions = registerShellOptions(options)

const runtime = createPluginRuntime(app.getPath('userData'), log, options)

// Bundled plugins are built from plugins/ into modules/ (see scripts/build-plugins.mts).
// They are listed first, so a user plugin can't replace a bundled one.
const bundledPluginsDir = app.isPackaged
  ? path.join(app.getAppPath(), 'modules')
  : path.resolve(__dirname, '../modules')

const pluginSource = new FsPluginSource(
  [
    { dir: bundledPluginsDir, origin: 'bundled' },
    { dir: path.join(app.getPath('userData'), 'modules'), origin: 'user' }
  ],
  log
)
// Tier-0 configuration, read before plugins activate: plugin selection and activation order. It
// can't live in app-state, which needs storage.
const userDataDir = app.getPath('userData')
let bootstrapConfig = loadBootstrapConfig(userDataDir, log)
const pluginManager = new PluginManager(pluginSource, runtime, log, toPluginSelection(bootstrapConfig))

function persistPluginSelection(disabledPlugins: string[], enabledPlugins: string[]) {
  const updated = { ...bootstrapConfig, disabledPlugins, enabledPlugins }
  saveBootstrapConfig(userDataDir, updated)
  bootstrapConfig = updated
}

/** Folder an active plugin's files are served from over PLUGIN_SCHEME: its renderer code, or its static files. */
function rendererRootFor(pluginId: string) {
  const plugin = pluginManager.get(pluginId)
  return plugin && pluginFilesRoot(plugin.location, plugin.manifest)
}

function remoteEntryFor(pluginId: string) {
  const entry = pluginManager.get(pluginId)?.manifest.renderer?.entry
  return entry && pluginUrl(pluginId, path.basename(entry))
}

/** URL of a file in a plugin's renderer folder, which the plugin protocol serves. */
function iconUrlFor(pluginId: string, relativePath: string) {
  return pluginManager.get(pluginId)?.manifest.renderer ? pluginUrl(pluginId, relativePath) : undefined
}

registerPluginSchemePrivileges()

// On Linux under Wayland (Ubuntu's default, and WSLg), Electron otherwise runs through XWayland, and the frame
// the compositor gives that window cannot be resized by dragging its edges. Asking for the native platform
// gives a frame that can; on an X11 session the hint changes nothing.
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('ozone-platform-hint', 'auto')
  // Avoid Chromium's GTK chooser, where double-click currently reports cancellation. Portal v3 works; v4 retains
  // support for defaultPath, while older portals may ignore it.
  app.commandLine.appendSwitch('xdg-portal-required-version', '3')
}

// Layouts are kept by the app-state plugin. Its service is looked up on each use, since it only exists once
// that plugin has activated; the shell is not a manifest plugin, so it reads the registry directly.
const appState = () => (runtime.services.has('app.state') ? runtime.services.get<AppState>('app.state') : undefined)

const layout = new LayoutService(
  runtime.extensions,
  runtime.contextKeys,
  { remoteEntryFor, iconUrlFor },
  {
    persistence: createAppStatePersistence(appState),
    log
  }
)
let layoutHost: LayoutHost

const theme = new ThemeService(runtime.extensions, createElectronThemePort(nativeTheme), {
  // The application-wide selection is a tier-0 option; only the per-window overrides live in app-state.
  persistence: createThemeOptionsPersistence(shellOptions, options, appState),
  log
})
// Saving the Appearance page is what changes the running theme (there is no command for it).
bindAppearanceToTheme(shellOptions, theme)
// The font roles and fonts plugins contribute, and the user's choices for them (the `fonts` option, also tier 0).
const fonts = new FontService(runtime.extensions, { settings: shellOptions.get().fonts, fileUrl: pluginUrl, log })
/** Reads the system text size into the fonts; at most every two seconds, since it runs as windows gain focus. */
let textScaleReadAt = 0
async function followSystemTextScale() {
  if (Date.now() - textScaleReadAt < 2000) return
  textScaleReadAt = Date.now()
  fonts.setTextScale(await readSystemTextScale())
}
bindFontsToService(shellOptions, fonts)
let themeHost: ThemeHost
const reveal = createWindowReveal(log)

// Dialogs go to the window the user is working in: the focused one, else the first.
const dialogs = new DialogService(runtime.extensions, runtime.events, {
  remoteEntryFor,
  targetWindow: () => (BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0])?.id,
  log
})

async function bootstrap() {
  const shell = createPluginContext(SHELL_CONTRIBUTOR_ID, runtime).context

  bindRouterToElectron(runtime.ipc)
  forwardEventsToWindows(runtime.events, () => BrowserWindow.getAllWindows(), log)
  registerShellEvents(shell, runtime)
  registerMenuBarIpc(shell, event => runtime.events.publish(event), log)
  handlePluginProtocol(rendererRootFor)
  registerCoreMenus(shell)
  registerLogging(shell, runtime)
  registerLicenses(shell, runtime, {
    shellDir: path.join(__dirname, 'licenses'),
    appName: 'Tessera',
    appVersion: app.getVersion(),
    plugins: () => pluginManager.discoveredPlugins,
    fonts: () => fonts.snapshot(),
    log
  })
  registerProblems(shell, runtime, problems)
  registerViewsIpc(shell, remoteEntryFor, iconUrlFor, log)
  registerCommandsIpc(shell, log)
  layoutHost = registerLayout(shell, runtime, layout, iconUrlFor)
  shell.subscriptions.push(...registerFontRoles(shell))
  themeHost = registerTheme(shell, runtime, theme, fonts)
  registerInitialTheme(windowId => themeHost.snapshotFor(windowId), log)
  registerWindowReady(shell, reveal, dialogs)
  registerOptions(shell, runtime, {
    options,
    remoteEntryFor,
    targetWindow: () => (BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0])?.id,
    log
  })
  registerPluginManagement(shell, pluginManager, persistPluginSelection, log)
  // Provided before the plugins activate, so a plugin can require them
  registerDialogs(shell, runtime, dialogs, {
    prompts: createElectronPrompts({ dialog, BrowserWindow }, dialogs),
    files: createElectronFiles({ dialog, BrowserWindow, shell: electronShell, app }, log)
  })
  // Registered before the plugins activate, so it runs before the storage plugin closes the store.
  runtime.lifecycle.onShuttingDown(() => trackedWindows.flush())
  // Options are a plain file, so this owes nothing to the storage plugins; it settles any coalesced write.
  runtime.lifecycle.onShuttingDown(() => options.flush())
  // The theme is a tier-0 option, so it is known before any plugin runs. A selection naming a plugin's theme
  // resolves to the default until that plugin registers it, then the theme manager re-resolves on its own.
  await themeHost.load()
  // Before the first window, so it opens at the right size.
  await followSystemTextScale()
  await pluginManager.activateAll()
  runtime.lifecycle.onShutDown(flushLogManager)
  layout.refresh() // a plugin's renderer is only known once it has activated
  // Builds that kept the theme in app-state: brought over once, now that app-state is awake.
  await importLegacyThemeSelection(appState, options, shellOptions, log)
}

let windowsCreated = 0

const DEFAULT_WINDOW_SIZE = { width: 1200, height: 800 }
const windowStates = createWindowStateStore(appState)
const trackedWindows = createWindowStateGroup()

async function createWindow() {
  // The first window is the primary one; its layout and its position and size are kept under a stable key,
  // not its per-session id.
  const key = windowsCreated++ === 0 ? PRIMARY_WINDOW_KEY : `window-${windowsCreated}`

  const state = restoreWindowState(
    await windowStates.load(key).catch(err => {
      log.warn(`[window] Could not load the window state: ${err}`)
      return undefined
    }),
    DEFAULT_WINDOW_SIZE,
    screen.getAllDisplays().map(display => display.workArea)
  )

  const win = new BrowserWindow({
    ...DEFAULT_WINDOW_SIZE,
    ...state,
    ...(usableWindowIcon ? { icon: usableWindowIcon } : {}),
    // Hidden until its theme is applied and its first frame is ready, so there is no flash of an unthemed window.
    show: false,
    webPreferences: {
      // Built next to app.js by shell/preload/vite.config.ts
      preload: path.join(__dirname, 'preload.js')
    }
  })
  if (usableWindowIcon) win.setIcon(usableWindowIcon)

  trackedWindows.track(win, current => windowStates.save(key, current), {
    log,
    workAreaOf: bounds => screen.getDisplayMatching(bounds).workArea,
    initial: state
  })

  // Attached, with its saved layout loaded, before the page loads so its first layout request is right.
  const id = win.id
  await layoutHost.attachWindow(id, key)
  win.on('closed', () => {
    layoutHost.detachWindow(id).catch(err => log.error('[layout] Could not save the layout', err))
  })

  const themed = await themeHost.attachWindow(id, key)
  win.setBackgroundColor(windowBackground(themed, theme.list()))
  // Maximizing shows a hidden window, so it waits for the reveal.
  reveal.track(win, {
    show: () => {
      if (state.maximized) win.maximize()
      win.show()
    }
  })
  win.on('closed', () => {
    themeHost.detachWindow(id).catch(err => log.error('[theme] Could not save the theme', err))
  })
  win.on('closed', () => dialogs.windowClosed(id))

  loadRendererPage(win, shouldLoadBuiltRenderer(app.isPackaged), __dirname)
  return win
}

app.whenReady().then(async () => {
  await bootstrap()
  Menu.setApplicationMenu(null)
  const win = await createWindow()
  // Quitting runs the ShuttingDown listeners, deactivates every plugin, then quits.
  // Inside ready, because powerMonitor can't be used before it.
  installQuitHandling(app, runtime.lifecycle, pluginManager, log, osShutdownSources(win), {
    // No one vetoed, and the windows' state is saved: hide them before the plugins deactivate, so no one sees a
    // window lose its theme (the theme is a plugin's) in the moment before it closes.
    confirmed: () => {
      trackedWindows.freeze()
      const windows = BrowserWindow.getAllWindows()
      const background = windows[0]?.getBackgroundColor()
      for (const window of windows) window.hide()
      // A slow shutdown (a last backup, say) shows that Tessera is still closing; the app's exit closes it.
      setTimeout(
        () => openClosingNotice(options => new BrowserWindow(options), background),
        CLOSING_NOTICE_DELAY_MS
      ).unref()
    }
  })
  await runtime.lifecycle.markStarted()
})

app.on('browser-window-focus', (_event, win) => {
  layoutHost?.focus(win.id)
  themeHost?.focus(win.id)
  // The text size is changed in the system's settings, so coming back to Tessera is when it may differ.
  void followSystemTextScale()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
