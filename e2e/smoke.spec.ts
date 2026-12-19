// e2e/smoke.spec.ts — the built app starts, shows its main window, and renders the shell.
import { expect, test } from './fixtures'

test('launches and shows the main window', async ({ app, window }) => {
  await expect(window).toHaveTitle('Tessera')
  await expect(window.getByRole('navigation', { name: 'Application menu' })).toBeVisible()

  // The window is created hidden and shown once the renderer reports its first frame
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some(w => w.isVisible())))
    .toBe(true)
})

test('keeps the profile out of the real user data', async ({ app }) => {
  const userData = await app.evaluate(({ app }) => app.getPath('userData'))
  expect(userData).toContain('tessera-e2e-')
})
