// e2e/menus.spec.ts — the menu bar with a real pointer: one click opens a menu, and while one is open, the pointer
// moves between them; leaving the bar and its menus, or choosing a command, ends that.
import { expect, test } from './fixtures'

test('one click opens a menu, the pointer moves between menus, and leaving closes them', async ({ window }) => {
  const bar = window.getByRole('navigation', { name: 'Application menu', includeHidden: true })
  // An open menu hides the rest of the window from assistive technology; the bar is still there to point at.
  const name = (label: string) => bar.getByRole('button', { name: label, includeHidden: true })
  const menu = (label: string) => window.getByRole('menu', { name: `${label} menu` })

  await name('File').click()
  await expect(menu('File')).toBeVisible()

  // One click on another menu's name opens it.
  await name('Tools').click()
  await expect(menu('Tools')).toBeVisible()
  await expect(menu('File')).toBeHidden()

  // While one is open, hovering another's name opens it.
  await name('Help').hover()
  await expect(menu('Help')).toBeVisible()
  await expect(menu('Tools')).toBeHidden()

  // Moving down into the open menu keeps it open.
  await menu('Help').getByRole('menuitem').first().hover()
  await window.waitForTimeout(500)
  await expect(menu('Help')).toBeVisible()

  // Leaving the bar and its menus closes it, and hovering a name no longer opens one.
  await window.mouse.move(900, 600)
  await expect(menu('Help')).toBeHidden()
  await name('View').hover()
  await window.waitForTimeout(300)
  await expect(window.getByRole('menu')).toHaveCount(0)
})
