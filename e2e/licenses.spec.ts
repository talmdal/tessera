// e2e/licenses.spec.ts — Help ▸ Licences… in the built app: Tessera's own licence from dist/licenses, the shell's
// packages, and the bundled fonts plugin's OFL text from its manifest with the fonts it contributes.
import { expect, test } from './fixtures'

test('Help ▸ Licences… shows Tessera’s licence, then a tab per licence', async ({ window }) => {
  const menu = window.getByRole('navigation', { name: 'Application menu' })
  await menu.getByRole('button', { name: 'Help' }).click()

  // Licences sits above About Tessera, which is the last item.
  const items = window.getByRole('menuitem')
  await expect(items.last()).toHaveText(/About Tessera/)
  await window.getByRole('menuitem', { name: /Licences/ }).click()
  const dialog = window.getByRole('dialog', { name: 'Licences' })

  const tabs = dialog.getByRole('tab')
  await expect(tabs.first()).toHaveText('Tessera')
  await expect(dialog.getByRole('tab', { name: 'MIT', exact: true })).toBeVisible()
  const panel = dialog.getByRole('tabpanel')
  await expect(panel.getByLabel('The licence of Tessera')).toContainText('Copyright (c) 2026')

  await dialog.getByRole('tab', { name: 'MIT', exact: true }).click()
  await expect(panel.getByRole('cell', { name: 'react', exact: true })).toBeVisible()
  await expect(panel.getByRole('cell', { name: 'electron', exact: true })).toBeVisible()

  await dialog.getByRole('tab', { name: 'OFL-1.1' }).click()
  await expect(panel.getByRole('cell', { name: 'Inter', exact: true })).toBeVisible()
  await expect(panel.getByRole('cell', { name: 'JetBrains Mono', exact: true })).toBeVisible()
  const text = panel.getByLabel(/The text of the SIL Open Font License/)
  await expect(text).toContainText('SIL OPEN FONT LICENSE Version 1.1')
  // The text is shown once, without any one font's copyright line in it.
  await expect(text).not.toContainText('The Inter Project Authors')
})
