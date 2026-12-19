import path from 'node:path'
import type { BrowserWindow } from 'electron'

type RendererWindow = Pick<BrowserWindow, 'loadFile' | 'loadURL'>

/**
 * Packaged builds load the renderer built next to the main bundle. So does an unpackaged run with
 * TESSERA_BUILT_RENDERER=1, which the end-to-end tests set so they need no Vite dev server.
 */
export function shouldLoadBuiltRenderer(isPackaged: boolean, env: NodeJS.ProcessEnv = process.env): boolean {
  return isPackaged || env.TESSERA_BUILT_RENDERER === '1'
}

export function loadRendererPage(win: RendererWindow, builtRenderer: boolean, mainDirectory: string): void {
  if (builtRenderer) void win.loadFile(path.join(mainDirectory, 'index.html'))
  else void win.loadURL('http://localhost:5173')
}
