// A view names what its text is for (a font role), never a font, size or weight. This test is what keeps that true:
// it reads every view in the shell, @tessera/ui and the bundled plugins. See docs/font-roles-design.md, decision 1.
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(__dirname, '../..')

/** Where views live. */
const ROOTS = [
  'shell/renderer',
  'tessera-ui',
  ...fs
    .readdirSync(path.join(root, 'plugins'), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => `plugins/${entry.name}/src/renderer`)
]

/** The only places allowed to set fonts, and why. */
const ALLOWED: Record<string, string> = {
  'shell/renderer/theme/createShellTheme.ts': 'turns the roles into the MUI theme',
  'tessera-ui/typography.ts': "roleSx and strong: a role's emphasis",
  'tessera-ui/Icon.tsx': "a missing icon's letter, sized to the icon, not text",
  'shell/renderer/options/FontsPage.tsx': 'where fonts are chosen: each font in the picker is drawn in its own face'
}

const RULES: { pattern: RegExp; why: string }[] = [
  { pattern: /\bfont(Family|Weight|Style|VariantNumeric)\b/, why: 'sets a font property; use a role' },
  { pattern: /\bfontSize\s*:/, why: 'sets a font size; use a role' },
  // Icons take a size by name; anything else is text.
  { pattern: /\bfontSize=(?!"(small|medium|large|inherit)")/, why: 'sets a font size; use a role' },
  // `font: 'inherit'` is allowed: it makes a native control take the font of the role around it.
  { pattern: /\bfont\s*:\s*['"`](?!inherit['"`])/, why: 'sets a font; use a role' },
  {
    pattern:
      /variant=["'](h[1-6]|subtitle[12]|body[12]|overline)["']|typography:\s*['"](h[1-6]|subtitle[12]|body[12]|overline)['"]/,
    why: "names one of MUI's variants; name the role instead (title, heading, body, caption, label, …)"
  }
]

function sourceFiles(dir: string): string[] {
  const full = path.join(root, dir)
  if (!fs.existsSync(full)) return []
  return fs.readdirSync(full, { withFileTypes: true }).flatMap(entry => {
    const relative = `${dir}/${entry.name}`
    if (entry.isDirectory()) return sourceFiles(relative)
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [relative] : []
  })
}

/** Comments may talk about fonts. */
const isComment = (line: string) => /^\s*(\/\/|\/?\*)/.test(line)

describe('font roles in views', () => {
  const files = ROOTS.flatMap(sourceFiles)

  it('finds the views', () => {
    expect(files).toContain('plugins/accounts/src/renderer/register/Register.tsx')
    expect(files).toContain('shell/renderer/menus/MenuBar.tsx')
  })

  it('never sets a font, size or weight, or names an MUI variant, outside the allowed places', () => {
    const findings: string[] = []
    for (const file of files) {
      if (file in ALLOWED) continue
      fs.readFileSync(path.join(root, file), 'utf8')
        .split('\n')
        .forEach((line, index) => {
          if (isComment(line)) return
          for (const { pattern, why } of RULES) {
            if (pattern.test(line)) findings.push(`${file}:${index + 1} ${why}: ${line.trim()}`)
          }
        })
    }
    expect(findings).toEqual([])
  })

  it('allows only files that exist, so the list cannot go stale', () => {
    for (const file of Object.keys(ALLOWED)) expect(fs.existsSync(path.join(root, file)), file).toBe(true)
  })
})
