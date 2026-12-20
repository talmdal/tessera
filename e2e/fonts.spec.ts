// e2e/fonts.spec.ts — a role set to a bundled font is drawn in it: the fonts-tessera plugin's files are served over
// the plugin protocol, declared under the font's id, and loaded before the window is shown.
import { expect, test } from './fixtures'

test.use({
  options: {
    shell: {
      version: 2,
      values: { fonts: { roles: { body: { font: { kind: 'contributed', id: 'fonts-tessera.inter' } } } } }
    }
  }
})

test('draws body text in a bundled font, loaded before the window is shown', async ({ app, window }) => {
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some(w => w.isVisible())))
    .toBe(true)

  const faces = await window.evaluate(() =>
    [...document.fonts].filter(f => f.family.includes('fonts-tessera.inter')).map(f => f.status)
  )
  expect(faces).toEqual(['loaded'])

  const family = await window.evaluate(() => getComputedStyle(document.body).fontFamily)
  expect(family.startsWith('"fonts-tessera.inter"')).toBe(true)
  // The face is really there: text in it measures differently from the system font's.
  const differs = await window.evaluate(() => {
    const width = (font: string) => {
      const context = document.createElement('canvas').getContext('2d')!
      context.font = font
      return context.measureText('Tessera 1,204.55').width
    }
    return width('13px "fonts-tessera.inter"') !== width('13px system-ui')
  })
  expect(differs).toBe(true)
})

test('the Fonts page lists the bundled and the installed fonts', async ({ window }) => {
  const menu = window.getByRole('navigation', { name: 'Application menu' })
  await menu.getByRole('button', { name: 'Tools' }).click()
  await window.getByRole('menuitem', { name: /Options/ }).click()
  const dialog = window.getByRole('dialog', { name: 'Options' })
  await dialog.getByRole('button', { name: 'Fonts' }).click()

  const body = dialog.getByRole('combobox', { name: 'Body font' })
  await expect(body).toHaveValue('Inter')
  await body.click()

  // The installed fonts come from the Local Font Access API, which Electron allows the shell's pages without asking.
  const list = window.getByRole('listbox')
  await expect(list.getByText('Bundled with Tessera')).toBeVisible()
  await expect(list.getByText('Installed')).toBeVisible()
  await expect(list.getByRole('option', { name: 'JetBrains Mono' })).toHaveCSS('font-family', /^"fonts-tessera.mono"/)
})
