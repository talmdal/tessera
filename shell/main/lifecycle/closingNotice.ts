// shell/main/lifecycle/closingNotice.ts — "Closing Tessera…": a small window shown while a slow shutdown finishes
// (the book's last backup, say), after the main windows have been hidden. A quick shutdown never shows it.
//
// It is a plain page in the colours of the window it stands in for: by the time it shows, the plugins — the theme
// among them — may be gone, so it owes nothing to them, and runs no script at all.

/** How long a shutdown runs, with the windows hidden, before the notice shows. */
export const CLOSING_NOTICE_DELAY_MS = 400

const HEX = /^#(?:[0-9a-f]{2})?([0-9a-f]{6})$/i

/** The background as `#rrggbb`: Electron reports `#aarrggbb` for a colour with alpha. Anything else is white. */
export function opaqueColour(colour: string | undefined): string {
  const match = colour?.match(HEX)
  return match ? `#${match[1].toLowerCase()}` : '#ffffff'
}

/** Text that reads on a background: near-black on a light one, near-white on a dark one. */
export function textColourFor(background: string): string {
  const hex = opaqueColour(background).slice(1)
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4)
  return luminance > 0.4 ? '#1f1f1f' : '#f2f2f2'
}

/** The notice's page: a spinner and "Closing Tessera…", centred, with nothing it may load or run. */
export function closingNoticeHtml(background: string, appName = 'Tessera'): string {
  const bg = opaqueColour(background)
  const fg = textColourFor(bg)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${appName}</title>
<style>
  html, body { margin: 0; height: 100%; }
  body {
    display: flex; align-items: center; justify-content: center; gap: 12px;
    background: ${bg}; color: ${fg};
    font: 13px system-ui, "Segoe UI", Roboto, sans-serif;
    user-select: none; cursor: default;
    border: 1px solid color-mix(in srgb, ${fg} 20%, transparent); box-sizing: border-box;
  }
  .spinner {
    width: 14px; height: 14px; border-radius: 50%;
    border: 2px solid currentColor; border-right-color: transparent; opacity: 0.7;
    animation: turn 0.9s linear infinite;
  }
  @keyframes turn { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
</style>
</head>
<body><div class="spinner" aria-hidden="true"></div><div role="status">Closing ${appName}…</div></body>
</html>`
}

/** The part of an Electron window the notice uses. */
export interface NoticeWindow {
  loadURL(url: string): Promise<void>
  once(event: 'ready-to-show', listener: () => void): unknown
  show(): void
}

export type NoticeWindowFactory = (options: {
  width: number
  height: number
  title: string
  frame: false
  resizable: false
  minimizable: false
  maximizable: false
  fullscreenable: false
  center: true
  show: false
  backgroundColor: string
  webPreferences: { javascript: false; sandbox: true; contextIsolation: true }
}) => NoticeWindow

/** Opens the notice, shown once its page is drawn so it never appears blank. */
export function openClosingNotice(create: NoticeWindowFactory, background: string | undefined): NoticeWindow {
  const bg = opaqueColour(background)
  const win = create({
    width: 260,
    height: 64,
    title: 'Tessera',
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    center: true,
    show: false,
    backgroundColor: bg,
    webPreferences: { javascript: false, sandbox: true, contextIsolation: true }
  })
  win.once('ready-to-show', () => win.show())
  void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(closingNoticeHtml(bg))}`).catch(() => {})
  return win
}
