import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MenuBarSnapshot } from '../../shared/menus/types'

const { execute } = vi.hoisted(() => ({ execute: vi.fn() }))
vi.mock('../../shell/renderer/state/ShellState', () => ({
  useLayoutActions: () => ({ execute })
}))

import { MenuBar } from '../../shell/renderer/menus/MenuBar'
import { MenuBarProvider } from '../../shell/renderer/menus/MenuBarProvider'

const snapshot: MenuBarSnapshot = {
  menus: [
    {
      type: 'submenu',
      id: 'shell.file',
      label: '&File',
      children: [
        { type: 'item', id: 'open', label: '&Open', command: 'book.open', accelerator: 'CmdOrCtrl+O' },
        { type: 'separator' },
        {
          type: 'submenu',
          id: 'export',
          label: 'Export',
          children: [{ type: 'item', id: 'csv', label: 'CSV', command: 'book.export.csv' }]
        }
      ]
    }
  ],
  enabledCommands: { 'book.open': true, 'book.export.csv': false }
}

function renderMenuBar(value = snapshot) {
  return render(
    <MenuBarProvider source={{ get: async () => value, onDidChange: () => () => {} }}>
      <MenuBar />
    </MenuBarProvider>
  )
}

describe('themed menu bar', () => {
  beforeEach(() => execute.mockClear())

  it('renders the contributed menu in the window and runs enabled commands', async () => {
    const user = userEvent.setup()
    renderMenuBar()

    await user.click(await screen.findByRole('button', { name: 'File' }))
    const open = await screen.findByRole('menuitem', { name: /Open/ })
    expect(open).toHaveTextContent('Ctrl+O')
    await user.click(open)

    expect(execute).toHaveBeenCalledWith('book.open')
  })

  it('shows disabled commands as unavailable and renders contributed submenus', async () => {
    const user = userEvent.setup()
    renderMenuBar()

    await user.click(await screen.findByRole('button', { name: 'File' }))
    const exportMenu = await screen.findByRole('menuitem', { name: 'Export' })
    await user.click(exportMenu)

    expect(await screen.findByRole('menuitem', { name: 'CSV' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('runs enabled menu accelerators while the popup is closed', async () => {
    renderMenuBar()
    await screen.findByRole('button', { name: 'File' })

    fireEvent.keyDown(document, { key: 'o', ctrlKey: true })

    expect(execute).toHaveBeenCalledWith('book.open')
  })
})
