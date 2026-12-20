// "Closing Tessera…": the small window a slow shutdown shows once the main windows are hidden.
import { describe, expect, it, vi } from 'vitest'
import {
  closingNoticeHtml,
  opaqueColour,
  openClosingNotice,
  textColourFor,
  type NoticeWindow
} from '../../shell/main/lifecycle/closingNotice'

describe('the closing notice’s colours', () => {
  it('takes the window’s background, dropping any alpha Electron reports', () => {
    expect(opaqueColour('#FAFAFA')).toBe('#fafafa')
    expect(opaqueColour('#ff121212')).toBe('#121212')
  })

  it('falls back to white for anything that is not a colour', () => {
    expect(opaqueColour(undefined)).toBe('#ffffff')
    expect(opaqueColour('red')).toBe('#ffffff')
  })

  it('writes dark text on a light background and light text on a dark one', () => {
    expect(textColourFor('#fafafa')).toBe('#1f1f1f')
    expect(textColourFor('#121212')).toBe('#f2f2f2')
  })
})

describe('the closing notice’s page', () => {
  it('says Tessera is closing, in the window’s colours', () => {
    const html = closingNoticeHtml('#121212')

    expect(html).toContain('<div role="status">Closing Tessera…</div>')
    expect(html).toContain('background: #121212; color: #f2f2f2;')
  })

  it('may load and run nothing, and keeps still for those who asked for less motion', () => {
    const html = closingNoticeHtml('#fafafa')

    expect(html).toContain(`content="default-src 'none'; style-src 'unsafe-inline'"`)
    expect(html).not.toMatch(/<script/i)
    expect(html).toContain('@media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }')
  })
})

describe('opening the closing notice', () => {
  function fakeWindow() {
    let ready: (() => void) | undefined
    const win = {
      loadURL: vi.fn(async () => {}),
      once: vi.fn((_event: 'ready-to-show', listener: () => void) => {
        ready = listener
      }),
      show: vi.fn()
    } satisfies NoticeWindow
    return { win, drawn: () => ready?.() }
  }

  it('opens a small frameless window that runs no script, in the background colour', () => {
    const { win } = fakeWindow()
    const create = vi.fn(() => win)

    openClosingNotice(create, '#ff121212')

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        frame: false,
        resizable: false,
        center: true,
        show: false,
        backgroundColor: '#121212',
        webPreferences: { javascript: false, sandbox: true, contextIsolation: true }
      })
    )
    const url = win.loadURL.mock.calls[0][0] as string
    expect(url.startsWith('data:text/html;charset=utf-8,')).toBe(true)
    expect(decodeURIComponent(url.slice(url.indexOf(',') + 1))).toBe(closingNoticeHtml('#121212'))
  })

  it('shows only once its page is drawn, so it never appears blank', () => {
    const { win, drawn } = fakeWindow()

    openClosingNotice(() => win, '#fafafa')
    expect(win.show).not.toHaveBeenCalled()

    drawn()
    expect(win.show).toHaveBeenCalledTimes(1)
  })
})
