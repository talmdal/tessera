// shell/main/fonts/systemTextScale.ts
//
// The operating system's text-size setting, which the `fonts` option follows by default: Windows' accessibility
// "Text size" and GNOME's text-scaling factor. macOS has no system-wide equivalent. Chromium does not apply either
// to web content (measured on Electron 45 / Chromium 156 under WSLg with GNOME's factor at 1.25: devicePixelRatio
// and the root font size stayed put), so the shell applies it, once, through the font roles' base size.
// See docs/font-roles-design.md, "Following the system text size".
import { execFile } from 'node:child_process'

/** Runs a program and resolves with its standard output. Tests pass a fake. */
export type RunProgram = (file: string, args: string[]) => Promise<string>

const run: RunProgram = (file, args) =>
  new Promise((resolve, reject) => {
    execFile(file, args, { timeout: 2000, windowsHide: true }, (err, stdout) => (err ? reject(err) : resolve(stdout)))
  })

/**
 * `reg query HKCU\Software\Microsoft\Accessibility /v TextScaleFactor` prints the percentage as a hex DWORD:
 * `TextScaleFactor    REG_DWORD    0x7d` is 125 %. Windows writes nothing until the user changes it, which is 100 %.
 */
export function parseWindowsTextScale(output: string): number {
  const match = /TextScaleFactor\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(output)
  if (!match) return 1
  const percent = parseInt(match[1], 16)
  return percent >= 100 && percent <= 225 ? percent / 100 : 1
}

/** `gsettings get org.gnome.desktop.interface text-scaling-factor` prints a number: `1.25`. */
export function parseGnomeTextScale(output: string): number {
  const factor = Number(output.trim())
  return Number.isFinite(factor) && factor >= 0.5 && factor <= 3 ? factor : 1
}

/**
 * The system's text scale, 1 for 100 %. Anything that can't be read (no GNOME, no such value, a slow or missing
 * program) is 1: the setting is a refinement, and never worth failing over.
 */
export async function readSystemTextScale(
  platform: NodeJS.Platform = process.platform,
  runProgram: RunProgram = run
): Promise<number> {
  try {
    if (platform === 'win32')
      return parseWindowsTextScale(
        await runProgram('reg', ['query', 'HKCU\\Software\\Microsoft\\Accessibility', '/v', 'TextScaleFactor'])
      )
    if (platform === 'linux')
      return parseGnomeTextScale(
        await runProgram('gsettings', ['get', 'org.gnome.desktop.interface', 'text-scaling-factor'])
      )
  } catch {
    // Not available here: 100 %.
  }
  return 1
}
