import { contextBridge, ipcRenderer } from 'electron'
import { createLogger, type IpcRequest, type IpcResponse, type ThemeSnapshot } from '@tessera/types'
import { EVENT_CHANNEL, INVOKE_CHANNEL, ShellBridge, isIpcEvent } from '../../shared/ipc'
import { LOG_WRITE } from '../../shared/logging/types'
import { THEME_INITIAL } from '../../shared/theme/types'

const log = createLogger('preload', record => ipcRenderer.send(LOG_WRITE, record))

// Push events from the main process arrive on one channel and are routed here
// by name. The renderer only ever sees an event's data, never Electron's event.
const listeners = new Map<string, Set<(data: unknown) => void>>()

ipcRenderer.on(EVENT_CHANNEL, (_event, message: unknown) => {
  if (!isIpcEvent(message)) return
  for (const listener of [...(listeners.get(message.name) ?? [])]) {
    try {
      listener(message.data)
    } catch (err) {
      log.error(`[events] A listener for ${message.name} threw`, err)
    }
  }
})

/** Asked once, synchronously, so the page's first render already has its theme. Missing is not an error. */
function readInitialTheme(): ThemeSnapshot | undefined {
  try {
    return (ipcRenderer.sendSync(THEME_INITIAL) as ThemeSnapshot | null) ?? undefined
  } catch (err) {
    log.error('[theme] Could not read the initial theme', err)
    return undefined
  }
}

const api: ShellBridge = {
  initialTheme: readInitialTheme(),
  log: record => ipcRenderer.send(LOG_WRITE, record),

  invoke: async <TRes>(channel: string, data?: unknown) => {
    const request: IpcRequest = { channel, data }
    const response: IpcResponse<TRes> = await ipcRenderer.invoke(INVOKE_CHANNEL, request)
    if (response.ok) return response.data
    // contextBridge only preserves an Error's message, so the code travels in it.
    throw new Error(`${response.error.code}: ${response.error.message}`)
  },

  on: (name: string, listener: (data: any) => void) => {
    let set = listeners.get(name)
    if (!set) listeners.set(name, (set = new Set()))
    set.add(listener)
    return () => {
      set.delete(listener)
    }
  }
}

contextBridge.exposeInMainWorld('api', api)
