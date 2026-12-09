import path from 'node:path'
import type { BrowserWindow } from 'electron'

type RendererWindow = Pick<BrowserWindow, 'loadFile' | 'loadURL'>

export function loadRendererPage(win: RendererWindow, isPackaged: boolean, mainDirectory: string): void {
  if (isPackaged) void win.loadFile(path.join(mainDirectory, 'index.html'))
  else void win.loadURL('http://localhost:5173')
}
