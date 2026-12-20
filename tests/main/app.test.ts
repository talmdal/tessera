import { describe, it, expect, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

// -----------------------------
// 1. HOISTED MOCK — must be FIRST
// -----------------------------
vi.mock('electron', () => {
  const tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'tessera-userdata-'))
  const modulesDir = path.join(tmpUserData, 'modules')
  fs.mkdirSync(modulesDir)

  const tesseraDir = path.join(modulesDir, 'theme-tessera')
  fs.mkdirSync(tesseraDir)
  fs.writeFileSync(
    path.join(tesseraDir, 'manifest.json'),
    JSON.stringify({
      id: 'theme-tessera',
      name: 'Tessera Theme',
      version: '0.0.1',
      privileged: { entry: 'privileged/index.js' }
    })
  )
  fs.mkdirSync(path.join(tesseraDir, 'privileged'))
  fs.writeFileSync(
    path.join(tesseraDir, 'privileged/index.js'),
    `
      exports.activate = (context) => {
        context.extensions.contribute('theme-tessera', 'shell.themes', 'theme-tessera.tessera', {
          id: 'theme-tessera.tessera',
          label: 'Tessera',
          light: { primary: '#1976d2', background: { default: '#fafafa', paper: '#ffffff' } },
          dark: { primary: '#90caf9', background: { default: '#121212', paper: '#1e1e1e' } }
        })
      }
    `
  )

  const pluginDir = path.join(modulesDir, 'test-plugin')
  fs.mkdirSync(pluginDir)

  fs.writeFileSync(
    path.join(pluginDir, 'manifest.json'),
    JSON.stringify({
      id: 'test-plugin',
      name: 'Test Plugin',
      version: '0.0.1',
      privileged: { entry: 'privileged/index.js' },
      renderer: { entry: 'renderer/remoteEntry.js' },
      // Provided by the shell before plugins activate; a missing one would skip this plugin
      services: { requires: ['shell.prompts', 'shell.files'] }
    })
  )

  fs.mkdirSync(path.join(pluginDir, 'privileged'))
  fs.writeFileSync(
    path.join(pluginDir, 'privileged/index.js'),
    `
      exports.activate = (context) => {
        context.ipc.register('test-plugin:ping', async () => 'pong')
        context.commands.register('test-plugin.hello', () => 'hello')
        // Negative order must not move it ahead of File
        context.extensions.contribute('test-plugin', 'shell.menus', 'test-plugin.menu', { kind: 'menu', id: 'test-plugin.menu', label: 'Test', order: -100 })
        context.extensions.contribute('test-plugin', 'shell.menus', 'test-plugin.hello', { kind: 'item', id: 'test-plugin.hello', label: 'Hello', parent: 'test-plugin.menu', command: 'test-plugin.hello' })
        context.extensions.contribute('test-plugin', 'shell.views', 'test-plugin.hello', { id: 'test-plugin.hello', title: 'Hello', slot: 'shell.main', module: './HelloView' })
        context.extensions.contribute('test-plugin', 'shell.dialogs', 'test-plugin.name', { id: 'test-plugin.name', title: 'Name', module: './NameDialog' })
        const prompts = context.services.get('shell.prompts')
        context.commands.register('test-plugin.ask', () => prompts.show('test-plugin.name', { name: 'Home' }))
      }
    `
  )

  const handlers: Record<string, any> = {}
  const syncHandlers: Record<string, any> = {}
  const liveWindow = { id: 7, isDestroyed: () => false, webContents: { send: vi.fn() } }

  return {
    ipcMain: {
      handle: vi.fn((channel, fn) => {
        handlers[channel] = fn
      }),
      on: vi.fn((channel, fn) => {
        syncHandlers[channel] = fn
      }),
      __invoke: async (channel: string, payload: any) => {
        const handler = handlers[channel]
        if (!handler) throw new Error(`No IPC handler for ${channel}`)
        return handler({}, payload)
      },
      // A synchronous request, as the preload sends: the handler answers by setting returnValue
      __sendSync: (channel: string) => {
        const event: any = { sender: {} }
        syncHandlers[channel](event)
        return event.returnValue
      }
    },

    ipcRenderer: {
      invoke: vi.fn(async (channel, payload) => {
        const electron = await import('electron')
        return electron.ipcMain.__invoke(channel, payload)
      })
    },

    contextBridge: {
      exposeInMainWorld: vi.fn()
    },

    Menu: {
      buildFromTemplate: vi.fn((template: any[]) => {
        const find = (items: any[] | undefined, id: string): any =>
          items?.reduce((found, item) => found ?? (item.id === id ? item : find(item.submenu, id)), null) ?? null
        return { template, getMenuItemById: (id: string) => find(template, id) }
      }),
      setApplicationMenu: vi.fn()
    },

    nativeTheme: { themeSource: 'system', shouldUseDarkColors: false, on: vi.fn(), removeListener: vi.fn() },
    nativeImage: {
      createFromPath: vi.fn((iconPath: string) => ({ isEmpty: () => false, iconPath }))
    },

    dialog: {
      showMessageBox: vi.fn(),
      showOpenDialog: vi.fn(),
      showSaveDialog: vi.fn()
    },

    shell: { trashItem: vi.fn() },

    powerMonitor: { on: vi.fn() },

    screen: { getAllDisplays: () => [{ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }] },

    protocol: {
      registerSchemesAsPrivileged: vi.fn(),
      handle: vi.fn()
    },

    BrowserWindow: Object.assign(
      vi.fn(function () {
        return {
          id: 7,
          loadURL: vi.fn(),
          loadFile: vi.fn(),
          setBackgroundColor: vi.fn(),
          setIcon: vi.fn(),
          show: vi.fn(),
          maximize: vi.fn(),
          once: vi.fn(),
          isDestroyed: () => false,
          getNativeWindowHandle: vi.fn(() => Buffer.alloc(8)),
          on: vi.fn(),
          webContents: { openDevTools: vi.fn() }
        }
      }),
      { getAllWindows: () => [liveWindow], fromWebContents: () => ({ id: 7 }), getFocusedWindow: () => null }
    ),

    app: {
      setName: vi.fn(),
      setDesktopName: vi.fn(),
      commandLine: { appendSwitch: vi.fn(), hasSwitch: vi.fn(() => false) },
      getVersion: () => '1.2.3',
      isPackaged: false,
      whenReady: () => Promise.resolve(), // resolves immediately
      on: vi.fn(),
      quit: vi.fn(),
      getPath: vi.fn((key: string) => {
        if (key === 'userData') return tmpUserData
        return ''
      })
    }
  }
})

// -----------------------------
// 2. Import AFTER mock
// -----------------------------
import '../../shell/main/app'
import * as electron from 'electron'
import { LINUX_DESKTOP_FILENAME } from '../../shared/applicationIdentity'
import { SHELL_OPTIONS_DEFAULTS } from '../../shared/options/types'

// -----------------------------
// 3. Tests
// -----------------------------
describe('main process (dynamic plugin system)', () => {
  it('binds a single invoke channel', async () => {
    await electron.app.whenReady()
    expect(vi.mocked(electron.ipcMain.handle).mock.calls.map(c => c[0])).toEqual(['tessera:invoke'])
  })

  it('routes requests to the plugin handler on its namespaced channel', async () => {
    await vi.waitFor(() => expect(electron.Menu.setApplicationMenu).toHaveBeenCalled())
    const response = await (electron.ipcMain as any).__invoke('tessera:invoke', {
      channel: 'test-plugin:ping',
      data: {}
    })
    expect(response).toEqual({ ok: true, data: 'pong' })
  })

  it('leaves the native menu unset and exposes plugin menus to the renderer', async () => {
    await electron.app.whenReady()
    await vi.waitFor(() => expect(electron.Menu.setApplicationMenu).toHaveBeenCalled())

    expect(electron.Menu.setApplicationMenu).toHaveBeenCalledWith(null)
    expect(electron.Menu.buildFromTemplate).not.toHaveBeenCalled()

    const response = await (electron.ipcMain as any).__invoke('tessera:invoke', {
      channel: 'shell:menuBar.list'
    })
    expect(response.ok).toBe(true)
    expect(response.data.menus.map((menu: { id: string }) => menu.id)).toEqual([
      'shell.file',
      'shell.view',
      'test-plugin.menu',
      'shell.tools',
      'shell.help'
    ])
    expect(response.data.enabledCommands['test-plugin.hello']).toBe(true)
  })

  it('lists plugin views with the URL of the plugin remote entry', async () => {
    await vi.waitFor(() => expect(electron.Menu.setApplicationMenu).toHaveBeenCalled())

    const response = await (electron.ipcMain as any).__invoke('tessera:invoke', { channel: 'shell:views.list' })
    expect(response).toEqual({
      ok: true,
      data: [
        {
          id: 'test-plugin.hello',
          title: 'Hello',
          slot: 'shell.main',
          module: './HelloView',
          pluginId: 'test-plugin',
          remoteEntry: 'tessera-plugin://test-plugin/remoteEntry.js'
        }
      ]
    })
  })

  it('answers a window with its layout, listing the plugin view in the main area', async () => {
    await vi.waitFor(() => expect(electron.Menu.setApplicationMenu).toHaveBeenCalled())

    const response = await (electron.ipcMain as any).__invoke('tessera:invoke', { channel: 'shell:layout.get' })

    expect(response).toMatchObject({
      ok: true,
      data: {
        windowId: 7,
        main: { views: ['test-plugin.hello'], activeView: 'test-plugin.hello' },
        bars: { left: { views: [], collapsed: false } }
      }
    })
  })

  it('runs a layout command from the renderer and publishes the new layout', async () => {
    await vi.waitFor(() => expect(electron.Menu.setApplicationMenu).toHaveBeenCalled())
    const [window] = electron.BrowserWindow.getAllWindows() as any[]
    const before = window.webContents.send.mock.calls.length

    const reset = await (electron.ipcMain as any).__invoke('tessera:invoke', {
      channel: 'shell:commands.execute',
      data: { id: 'shell.layout.reset' }
    })
    const slot = await (electron.ipcMain as any).__invoke('tessera:invoke', {
      channel: 'shell:layout.slot.set',
      data: { slot: 'shell.top', collapsed: true }
    })

    expect(reset).toMatchObject({ ok: true })
    expect(slot).toMatchObject({ ok: true, data: { bars: { top: { collapsed: true } } } })
    expect(window.webContents.send.mock.calls.slice(before).map((call: any[]) => call[1].name)).toContain(
      'shell:layout.changed'
    )
  })

  it('answers a window with its theme, following the system by default', async () => {
    await vi.waitFor(() => expect(electron.Menu.setApplicationMenu).toHaveBeenCalled())

    const response = await (electron.ipcMain as any).__invoke('tessera:invoke', { channel: 'shell:theme.get' })

    expect(response).toMatchObject({
      ok: true,
      data: {
        state: { windowId: 7, theme: 'theme-tessera.tessera', mode: 'light', global: { mode: 'system' } },
        themes: [{ id: 'theme-tessera.tessera' }]
      }
    })
  })

  it('changes the theme the way the options dialog does: a session, a commit, the native theme follows', async () => {
    await vi.waitFor(() => expect(electron.Menu.setApplicationMenu).toHaveBeenCalled())
    const [window] = electron.BrowserWindow.getAllWindows() as any[]
    const before = window.webContents.send.mock.calls.length

    // Tools ▸ Options… mints the session and sends it to the window; the dialog commits with it.
    const opened = await (electron.ipcMain as any).__invoke('tessera:invoke', {
      channel: 'shell:commands.execute',
      data: { id: 'shell.options.open' }
    })
    expect(opened).toMatchObject({ ok: true })
    const openEvent = window.webContents.send.mock.calls
      .slice(before)
      .map((call: any[]) => call[1])
      .find((event: any) => event.name === 'shell:options.open')
    expect(openEvent?.data?.session).toBeDefined()

    const committed = await (electron.ipcMain as any).__invoke('tessera:invoke', {
      channel: 'shell:options.commit',
      data: {
        session: openEvent.data.session,
        changes: { shell: { ...SHELL_OPTIONS_DEFAULTS, appearance: { theme: 'theme-tessera.tessera', mode: 'dark' } } }
      }
    })

    expect(committed).toMatchObject({ ok: true, data: { shell: [] } })
    expect(electron.nativeTheme.themeSource).toBe('dark')
    expect(window.webContents.send.mock.calls.slice(before).map((call: any[]) => call[1].name)).toContain(
      'shell:theme.changed'
    )
    await expect(
      (electron.ipcMain as any).__invoke('tessera:invoke', { channel: 'shell:theme.get' })
    ).resolves.toMatchObject({ data: { state: { mode: 'dark' } } })
  })

  it('answers the preload synchronously with the window theme, so the first render is themed', async () => {
    await vi.waitFor(() => expect(electron.Menu.setApplicationMenu).toHaveBeenCalled())

    const snapshot = (electron.ipcMain as any).__sendSync('shell:theme.initial')

    expect(snapshot).toMatchObject({
      state: { windowId: 7, theme: 'theme-tessera.tessera', mode: expect.stringMatching(/^(light|dark)$/) },
      themes: [{ id: 'theme-tessera.tessera' }]
    })
  })

  it('creates the window hidden, painted in its theme colour, and shows it once page and renderer are ready', async () => {
    await vi.waitFor(() => expect(electron.Menu.setApplicationMenu).toHaveBeenCalled())
    const options = vi.mocked(electron.BrowserWindow).mock.calls[0][0] as any
    const win = vi.mocked(electron.BrowserWindow).mock.results[0].value as any
    if (process.platform === 'linux') {
      expect(electron.app.setDesktopName).toHaveBeenCalledWith(LINUX_DESKTOP_FILENAME)
    }

    const iconPath =
      process.platform === 'linux'
        ? path.join('branding', 'linux', '256x256.png')
        : process.platform === 'win32'
          ? path.join('branding', 'windows', 'tessera.ico')
          : undefined
    if (iconPath) {
      expect(options.icon.iconPath.endsWith(iconPath)).toBe(true)
      expect(win.setIcon).toHaveBeenCalledWith(
        expect.objectContaining({ iconPath: expect.stringMatching(/branding[/\\\\]/) })
      )
    } else {
      expect(options).not.toHaveProperty('icon')
    }

    expect(options.show).toBe(false)
    expect(win.loadURL).toHaveBeenCalledWith('http://localhost:5173')
    expect(win.loadFile).not.toHaveBeenCalled()
    expect(win.setBackgroundColor).toHaveBeenCalledWith(expect.stringMatching(/^#[0-9a-f]{6}$/i))
    expect(win.show).not.toHaveBeenCalled()

    // The page is ready to show, but its renderer has not said its first frame is ready
    const pageReady = win.once.mock.calls.find((call: any[]) => call[0] === 'ready-to-show')![1]
    pageReady()
    expect(win.show).not.toHaveBeenCalled()

    await (electron.ipcMain as any).__invoke('tessera:invoke', { channel: 'shell:window.ready' })

    expect(win.show).toHaveBeenCalledTimes(1)
  })

  it('lists no bar items when no plugin contributes any', async () => {
    await vi.waitFor(() => expect(electron.Menu.setApplicationMenu).toHaveBeenCalled())

    const response = await (electron.ipcMain as any).__invoke('tessera:invoke', { channel: 'shell:bar.items.list' })

    // The shell's own problem count shows only while something has been logged; plugins contributed nothing
    expect(response.ok).toBe(true)
    expect(response.data.filter((item: { pluginId: string }) => item.pluginId !== 'shell')).toEqual([])
  })

  it('follows the focused window', async () => {
    await vi.waitFor(() => expect(electron.Menu.setApplicationMenu).toHaveBeenCalled())
    const focus = vi.mocked(electron.app.on).mock.calls.find(([event]) => event === 'browser-window-focus')

    expect(focus).toBeDefined()
    expect(() => (focus![1] as any)({}, { id: 7 })).not.toThrow()
  })

  it('opens the window at the default size, and follows its position and size from then on', async () => {
    await vi.waitFor(() => expect(electron.Menu.setApplicationMenu).toHaveBeenCalled())
    const [options] = vi.mocked(electron.BrowserWindow).mock.calls[0] as any[]
    const window = vi.mocked(electron.BrowserWindow).mock.results[0].value as any

    expect(options).toMatchObject({ width: 1200, height: 800 })
    expect(options).not.toHaveProperty('x')
    expect(vi.mocked(window.on).mock.calls.map((call: any[]) => call[0])).toEqual(
      expect.arrayContaining(['resize', 'move', 'maximize', 'unmaximize', 'close'])
    )
  })

  it('registers the plugin scheme as privileged and serves it', async () => {
    await vi.waitFor(() =>
      expect(electron.protocol.handle).toHaveBeenCalledWith('tessera-plugin', expect.any(Function))
    )
    expect(electron.protocol.registerSchemesAsPrivileged).toHaveBeenCalledWith([
      expect.objectContaining({ scheme: 'tessera-plugin' })
    ])
  })

  it('pushes lifecycle changes to the open windows', async () => {
    const [window] = electron.BrowserWindow.getAllWindows() as any[]

    await vi.waitFor(() =>
      expect(window.webContents.send).toHaveBeenCalledWith('tessera:event', {
        name: 'shell:lifecycle.changed',
        data: { phase: 'started' }
      })
    )
  })
  // Last: it reports the window ready, which the window-reveal test needs not to have happened yet
  it("shows a dialog a plugin asks for in the window, and hands the window's answer back to the plugin", async () => {
    await vi.waitFor(() => expect(electron.Menu.setApplicationMenu).toHaveBeenCalled())
    const invoke = (channel: string, data?: unknown) =>
      (electron.ipcMain as any).__invoke('tessera:invoke', { channel, data })
    const [window] = electron.BrowserWindow.getAllWindows() as any[]
    const before = window.webContents.send.mock.calls.length

    await invoke('shell:window.ready')
    const asked = invoke('shell:commands.execute', { id: 'test-plugin.ask' })

    let open: any
    await vi.waitFor(() => {
      open = window.webContents.send.mock.calls
        .slice(before)
        .map((call: any[]) => call[1])
        .find((e: any) => e.name === 'shell:dialog.open')?.data
      expect(open).toBeDefined()
    })
    expect(open).toMatchObject({
      windowId: 7,
      title: 'Name',
      input: { name: 'Home' },
      dialog: {
        id: 'test-plugin.name',
        module: './NameDialog',
        pluginId: 'test-plugin',
        remoteEntry: 'tessera-plugin://test-plugin/remoteEntry.js'
      }
    })

    await expect(
      invoke('shell:dialog.close', { requestId: open.requestId, result: { name: 'Cottage' } })
    ).resolves.toMatchObject({ ok: true })
    await expect(asked).resolves.toEqual({ ok: true, data: { name: 'Cottage' } })
  })
})
