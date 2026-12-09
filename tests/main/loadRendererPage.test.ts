import { describe, expect, it, vi } from 'vitest'
import { loadRendererPage } from '../../shell/main/window/loadRendererPage'

describe('loadRendererPage', () => {
  it('loads the built renderer from the app directory when packaged', () => {
    const win = { loadFile: vi.fn(), loadURL: vi.fn() }

    loadRendererPage(win, true, '/app/dist')

    expect(win.loadFile).toHaveBeenCalledWith('/app/dist/index.html')
    expect(win.loadURL).not.toHaveBeenCalled()
  })

  it('uses the Vite server during development', () => {
    const win = { loadFile: vi.fn(), loadURL: vi.fn() }

    loadRendererPage(win, false, '/app/dist')

    expect(win.loadURL).toHaveBeenCalledWith('http://localhost:5173')
    expect(win.loadFile).not.toHaveBeenCalled()
  })
})
