import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MenuBarSnapshot } from '../../shared/menus/types'

const { execute } = vi.hoisted(() => ({ execute: vi.fn() }))
vi.mock('../../shell/renderer/state/ShellState', () => ({
  useLayoutActions: () => ({ execute })
}))

import { MENU_LEAVE_DELAY_MS, MenuBar } from '../../shell/renderer/menus/MenuBar'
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
        },
        { type: 'item', id: 'close', label: '&Close', command: 'book.close' }
      ]
    },
    {
      type: 'submenu',
      id: 'shell.view',
      label: '&View',
      children: [{ type: 'item', id: 'zoom', label: '&Zoom', command: 'view.zoom' }]
    }
  ],
  enabledCommands: { 'book.open': true, 'book.export.csv': false, 'book.close': true, 'view.zoom': true }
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

describe('the menu bar tracks the pointer while a menu is open', () => {
  beforeEach(() => execute.mockClear())

  // An open menu hides the rest of the window from assistive technology, so the bar's buttons are found hidden.
  const menuButton = (name: string) => screen.getByRole('button', { name, hidden: true })
  const openMenus = () => screen.queryAllByRole('menu').map(menu => menu.getAttribute('aria-label'))

  async function openFile() {
    const user = userEvent.setup()
    renderMenuBar()
    await user.click(await screen.findByRole('button', { name: 'File' }))
    await screen.findByRole('menu', { name: 'File menu' })
    return user
  }

  it('opens another menu with one click while one is open', async () => {
    const user = await openFile()

    await user.click(menuButton('View'))

    await waitFor(() => expect(openMenus()).toEqual(['View menu']))
    expect(menuButton('View')).toHaveAttribute('aria-expanded', 'true')

    // Now opened by a click, a second click closes it.
    await user.click(menuButton('View'))
    await waitFor(() => expect(openMenus()).toEqual([]))
  })

  it('opens another menu by hovering its name while one is open', async () => {
    const user = await openFile()

    await user.hover(menuButton('View'))

    await waitFor(() => expect(openMenus()).toEqual(['View menu']))
  })

  it('opens nothing on hover while no menu is open', async () => {
    const user = userEvent.setup()
    renderMenuBar()

    await user.hover(await screen.findByRole('button', { name: 'View' }))

    expect(openMenus()).toEqual([])
  })

  it('stops tracking once a command is chosen', async () => {
    const user = await openFile()

    await user.click(screen.getByRole('menuitem', { name: /Open/ }))
    await waitFor(() => expect(openMenus()).toEqual([]))
    await user.hover(menuButton('View'))

    expect(execute).toHaveBeenCalledWith('book.open')
    expect(openMenus()).toEqual([])
  })

  it('closes once the pointer has left the bar and its menus, but not on a brief crossing', async () => {
    await openFile()

    fireEvent.pointerMove(document.body)
    fireEvent.pointerMove(screen.getByRole('menuitem', { name: /Open/ }))
    await new Promise(resolve => setTimeout(resolve, MENU_LEAVE_DELAY_MS + 100))
    expect(openMenus()).toEqual(['File menu']) // back in time

    fireEvent.pointerMove(document.body)
    await waitFor(() => expect(openMenus()).toEqual([]))
  })

  it('leaves a menu opened from the keyboard open wherever the mouse is', async () => {
    renderMenuBar()
    fireEvent.keyDown(await screen.findByRole('button', { name: 'File' }), { key: 'ArrowDown' })
    await screen.findByRole('menu', { name: 'File menu' })

    fireEvent.pointerMove(document.body)
    await new Promise(resolve => setTimeout(resolve, MENU_LEAVE_DELAY_MS + 100))

    expect(openMenus()).toEqual(['File menu'])
  })

  it('closes on a click outside the bar and its menus', async () => {
    await openFile()

    fireEvent.pointerDown(document.body)

    await waitFor(() => expect(openMenus()).toEqual([]))
  })

  it('closes an open submenu when the pointer moves onto another entry', async () => {
    const user = await openFile()

    await user.hover(screen.getByRole('menuitem', { name: 'Export' }))
    await screen.findByRole('menu', { name: 'Export submenu' })
    // The open submenu hides its parent from assistive technology, as an open menu hides the bar.
    await user.hover(screen.getByRole('menuitem', { name: /Close/, hidden: true }))

    await waitFor(() => expect(openMenus()).toEqual(['File menu']))
  })
})
