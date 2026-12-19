import { describe, expect, it, vi } from 'vitest'
import { loadRendererPage, shouldLoadBuiltRenderer } from '../../shell/main/window/loadRendererPage'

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

describe('shouldLoadBuiltRenderer', () => {
  it('uses the built renderer when packaged', () => {
    expect(shouldLoadBuiltRenderer(true, {})).toBe(true)
  })

  it('uses the built renderer unpackaged only when TESSERA_BUILT_RENDERER=1', () => {
    expect(shouldLoadBuiltRenderer(false, {})).toBe(false)
    expect(shouldLoadBuiltRenderer(false, { TESSERA_BUILT_RENDERER: '0' })).toBe(false)
    expect(shouldLoadBuiltRenderer(false, { TESSERA_BUILT_RENDERER: '1' })).toBe(true)
  })
})
