import { vi } from 'vitest'

// Internal handler registry for ipcMain.handle
const handlers: Record<string, (...args: any[]) => any> = {}

// Electron mock
vi.mock('electron', () => {
  return {
    // -----------------------------
    // ipcMain mock
    // -----------------------------
    ipcMain: {
      handle: vi.fn((channel, fn) => {
        handlers[channel] = fn
      }),
      on: vi.fn(),

      // Internal helper used by tests
      __invoke: async (channel: string, ...args: any[]) => {
        const handler = handlers[channel]
        if (!handler) {
          throw new Error(`No IPC handler registered for ${channel}`)
        }
        return handler({}, ...args)
      }
    },

    // -----------------------------
    // ipcRenderer mock
    // -----------------------------
    ipcRenderer: {
      on: vi.fn(),
      sendSync: vi.fn(),
      invoke: vi.fn((channel, ...args) => {
        return (globalThis as any).__ipcInvoke(channel, ...args)
      })
    },

    // -----------------------------
    // contextBridge mock
    // -----------------------------
    contextBridge: {
      exposeInMainWorld: vi.fn((key, value) => {
        ;(globalThis as any)[key] = value
      })
    },

    // -----------------------------
    // BrowserWindow mock
    // -----------------------------
    BrowserWindow: Object.assign(
      vi.fn(function () {
        return {
          id: 1,
          loadURL: vi.fn(),
          setBackgroundColor: vi.fn(),
          show: vi.fn(),
          maximize: vi.fn(),
          once: vi.fn(),
          isDestroyed: () => false,
          getNativeWindowHandle: vi.fn(() => Buffer.alloc(8)),
          on: vi.fn(),
          webContents: {
            openDevTools: vi.fn()
          }
        }
      }),
      {
        getAllWindows: () => [],
        fromWebContents: () => ({ id: 1 }),
        getFocusedWindow: vi.fn(() => null),
        fromId: vi.fn(() => null)
      }
    ),

    // -----------------------------
    // Menu / dialog mocks
    // -----------------------------
    Menu: {
      // The fake menu's items are the template objects, so tests can observe enabled changes
      buildFromTemplate: vi.fn((template: any[]) => {
        const find = (items: any[] | undefined, id: string): any =>
          items?.reduce((found, item) => found ?? (item.id === id ? item : find(item.submenu, id)), null) ?? null
        return { template, getMenuItemById: (id: string) => find(template, id) }
      }),
      setApplicationMenu: vi.fn()
    },

    nativeTheme: { themeSource: 'system', shouldUseDarkColors: false, on: vi.fn(), removeListener: vi.fn() },

    dialog: {
      showMessageBox: vi.fn(async () => ({ response: 0 })),
      showOpenDialog: vi.fn(async () => ({ canceled: true, filePaths: [] })),
      showSaveDialog: vi.fn(async () => ({ canceled: true }))
    },

    shell: { trashItem: vi.fn(async () => {}) },

    powerMonitor: { on: vi.fn() },

    screen: { getAllDisplays: () => [{ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }] },

    protocol: {
      registerSchemesAsPrivileged: vi.fn(),
      handle: vi.fn()
    },

    // -----------------------------
    // app mock
    // -----------------------------
    app: {
      getVersion: () => '1.2.3',
      whenReady: () => Promise.resolve(),
      on: vi.fn(),
      quit: vi.fn(),
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      getPath: vi.fn((key: string) => 'C:/fake/userData')
    }
  }
})

// Bridge ipcRenderer.invoke → ipcMain.__invoke
// The Windows shutdown handler is a native addon that needs a real window handle.
vi.mock('@paymoapp/electron-shutdown-handler', () => ({
  default: {
    setWindowHandle: vi.fn(),
    blockShutdown: vi.fn(() => true),
    releaseShutdown: vi.fn(() => true),
    on: vi.fn()
  }
}))

;(globalThis as any).__ipcInvoke = async (channel: string, ...args: any[]) => {
  const electron = await import('electron')
  return (electron.ipcMain as any).__invoke(channel, ...args)
}
