import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Box, Button, Divider, Menu, MenuItem, Typography } from '@tessera/ui'
import type { MenuNode, SubmenuNode } from '../../../shared/menus/types'
import { useLayoutActions } from '../state/ShellState'
import { useMenuBar } from './MenuBarProvider'

interface OpenMenu {
  id: string
  anchor: HTMLElement
  /**
   * How it was opened. A click closes a menu a click opened; a menu hovering opened is the one the pointer just
   * reached, and a click on its name keeps it open.
   */
  via: 'click' | 'hover' | 'key'
}

/**
 * How long the pointer may be off the menu bar and its menus before the open menu closes: room for a move that
 * cuts a corner on its way from one menu to another.
 */
export const MENU_LEAVE_DELAY_MS = 300

/** The menu bar and every open menu or submenu: where the pointer may go while a menu is open. */
const MENU_SURFACES = '[data-menu-bar], [data-menu-surface]'

const onMenuSurface = (target: EventTarget | null) =>
  target instanceof Element && target.closest(MENU_SURFACES) !== null

/**
 * A menu that doesn't block the window: the menu takes the pointer, the full-window layer behind it doesn't, so
 * the menu bar stays live under an open menu. Clicking outside and leaving are handled by the menu bar instead.
 */
const nonBlocking = {
  hideBackdrop: true,
  disableEnforceFocus: true,
  sx: { pointerEvents: 'none' }
} as const
const surfacePaper = { sx: { pointerEvents: 'auto' }, 'data-menu-surface': '' } as Record<string, unknown>

export function MenuBar() {
  const { menus, enabledCommands } = useMenuBar()
  const { execute } = useLayoutActions()
  const [open, setOpen] = useState<OpenMenu | null>(null)

  const items = useMemo(() => menus.flatMap(flattenItems), [menus])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const item = items.find(
        candidate =>
          candidate.accelerator &&
          enabledCommands[candidate.command] &&
          matchesAccelerator(event, candidate.accelerator)
      )
      if (!item) return
      event.preventDefault()
      event.stopPropagation()
      execute(item.command)
    }

    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [items, enabledCommands, execute])

  const close = useCallback(() => setOpen(null), [])

  // While a menu is open the bar tracks the pointer: hovering another menu's name opens that one (below). It stops
  // when a command is chosen, on a click outside the bar and its menus, or once the pointer has left them.
  // A menu opened from the keyboard is not tracked: the mouse may rest anywhere, and Chromium sends pointer moves
  // when the layout changes even when it hasn't moved.
  const isOpen = open !== null
  const tracking = open !== null && open.via !== 'key'
  useEffect(() => {
    if (!isOpen) return
    let leaving: ReturnType<typeof setTimeout> | undefined
    const onMove = (event: PointerEvent) => {
      if (!tracking) return
      if (onMenuSurface(event.target)) {
        clearTimeout(leaving)
        leaving = undefined
      } else if (leaving === undefined) {
        leaving = setTimeout(close, MENU_LEAVE_DELAY_MS)
      }
    }
    const onDown = (event: PointerEvent) => {
      if (!onMenuSurface(event.target)) close()
    }
    document.addEventListener('pointermove', onMove, true)
    document.addEventListener('pointerdown', onDown, true)
    return () => {
      clearTimeout(leaving)
      document.removeEventListener('pointermove', onMove, true)
      document.removeEventListener('pointerdown', onDown, true)
    }
  }, [isOpen, tracking, close])

  return (
    <Box
      component="nav"
      aria-label="Application menu"
      data-menu-bar
      sx={{
        gridArea: 'menu',
        display: 'flex',
        alignItems: 'center',
        minHeight: 34,
        px: 0.75,
        gap: 0.25,
        // The page background, like the bars and the main area; the divider below sets it apart.
        bgcolor: 'background.default',
        borderBottom: 1,
        borderColor: 'divider'
      }}
    >
      {menus.map(menu => (
        <div key={menu.id}>
          <Button
            id={`menu-button-${menu.id}`}
            aria-haspopup="menu"
            aria-expanded={open?.id === menu.id}
            aria-controls={open?.id === menu.id ? `menu-${menu.id}` : undefined}
            onClick={event =>
              setOpen(current =>
                current?.id === menu.id && current.via !== 'hover'
                  ? null
                  : { id: menu.id, anchor: event.currentTarget, via: 'click' }
              )
            }
            onMouseEnter={event => {
              const anchor = event.currentTarget
              setOpen(current => (current && current.id !== menu.id ? { id: menu.id, anchor, via: 'hover' } : current))
            }}
            onKeyDown={event => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setOpen({ id: menu.id, anchor: event.currentTarget, via: 'key' })
              }
            }}
            sx={{
              minWidth: 0,
              px: 1,
              py: 0.35,
              color: 'text.primary',
              textTransform: 'none',
              typography: 'menu',
              '&:hover': { bgcolor: 'action.hover' }
            }}
          >
            {displayLabel(menu.label)}
          </Button>
          <Menu
            id={`menu-${menu.id}`}
            anchorEl={open?.id === menu.id ? open.anchor : null}
            open={open?.id === menu.id}
            onClose={close}
            {...nonBlocking}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            transformOrigin={{ vertical: 'top', horizontal: 'left' }}
            slotProps={{ paper: surfacePaper, list: { 'aria-label': `${displayLabel(menu.label)} menu` } }}
          >
            <MenuEntries
              parentId={menu.id}
              nodes={menu.children}
              enabledCommands={enabledCommands}
              execute={execute}
              close={close}
            />
          </Menu>
        </div>
      ))}
    </Box>
  )
}

interface EntryActions {
  enabledCommands: Record<string, boolean>
  execute(command: string): void
  close(): void
}

/** A menu's entries. At most one of their submenus is open: moving onto another entry closes it. */
function MenuEntries({ parentId, nodes, ...actions }: EntryActions & { parentId: string; nodes: MenuNode[] }) {
  const [submenu, setSubmenu] = useState<string | null>(null)
  return nodes.map((node, index) => (
    <MenuEntry
      key={node.type === 'separator' ? `${parentId}-separator-${index}` : node.id}
      node={node}
      {...actions}
      submenuOpen={node.type === 'submenu' && submenu === node.id}
      setSubmenuOpen={opened => setSubmenu(opened && node.type === 'submenu' ? node.id : null)}
    />
  ))
}

function MenuEntry({
  node,
  enabledCommands,
  execute,
  close,
  submenuOpen,
  setSubmenuOpen
}: EntryActions & { node: MenuNode; submenuOpen: boolean; setSubmenuOpen(open: boolean): void }) {
  const anchor = useRef<HTMLLIElement>(null)

  if (node.type === 'separator') return <Divider component="li" />

  if (node.type === 'submenu') {
    return (
      <>
        <MenuItem
          ref={anchor}
          aria-haspopup="menu"
          aria-expanded={submenuOpen}
          onMouseEnter={() => setSubmenuOpen(true)}
          onClick={() => setSubmenuOpen(true)}
          onKeyDown={event => {
            if (event.key === 'ArrowRight') {
              event.preventDefault()
              setSubmenuOpen(true)
            } else if (event.key === 'ArrowLeft' && submenuOpen) {
              event.preventDefault()
              setSubmenuOpen(false)
            }
          }}
        >
          <Typography component="span" sx={{ flex: 1 }}>
            {displayLabel(node.label)}
          </Typography>
          <Typography component="span" aria-hidden="true" color="text.secondary">
            ›
          </Typography>
        </MenuItem>
        <Menu
          anchorEl={anchor.current}
          open={submenuOpen && anchor.current !== null}
          onClose={() => setSubmenuOpen(false)}
          {...nonBlocking}
          anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'left' }}
          slotProps={{ paper: surfacePaper, list: { 'aria-label': `${displayLabel(node.label)} submenu` } }}
        >
          <MenuEntries
            parentId={node.id}
            nodes={node.children}
            enabledCommands={enabledCommands}
            execute={execute}
            close={close}
          />
        </Menu>
      </>
    )
  }

  const enabled = enabledCommands[node.command] === true
  return (
    <MenuItem
      disabled={!enabled}
      // Moving onto an item closes a sibling's open submenu.
      onMouseEnter={() => setSubmenuOpen(false)}
      onClick={() => {
        close()
        execute(node.command)
      }}
    >
      <Typography component="span" sx={{ flex: 1 }}>
        {displayLabel(node.label)}
      </Typography>
      {node.accelerator && (
        <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 3 }}>
          {displayAccelerator(node.accelerator)}
        </Typography>
      )}
    </MenuItem>
  )
}

function flattenItems(menu: SubmenuNode): Extract<MenuNode, { type: 'item' }>[] {
  const items: Extract<MenuNode, { type: 'item' }>[] = []
  const visit = (node: MenuNode) => {
    if (node.type === 'item') items.push(node)
    else if (node.type === 'submenu') node.children.forEach(visit)
  }
  menu.children.forEach(visit)
  return items
}

function displayLabel(label: string) {
  return label.replace(/&&|&/g, marker => (marker === '&&' ? '&' : ''))
}

function displayAccelerator(accelerator: string) {
  const isMac = navigator.platform.toLowerCase().includes('mac')
  const names: Record<string, string> = {
    CmdOrCtrl: isMac ? '⌘' : 'Ctrl',
    Cmd: '⌘',
    Ctrl: isMac ? '⌃' : 'Ctrl',
    Alt: isMac ? '⌥' : 'Alt',
    Shift: isMac ? '⇧' : 'Shift',
    Super: isMac ? '⌘' : 'Super'
  }
  return accelerator
    .split('+')
    .map(part => names[part] ?? part.toUpperCase())
    .join(isMac ? '' : '+')
}

export function matchesAccelerator(event: KeyboardEvent, accelerator: string) {
  const parts = accelerator.split('+')
  const key = parts.pop()
  if (!key || event.key.toLowerCase() !== key.toLowerCase()) return false

  const modifiers = new Set(parts)
  const isMac = navigator.platform.toLowerCase().includes('mac')
  const commandOrControl = modifiers.has('CmdOrCtrl')
  const ctrl = modifiers.has('Ctrl') || (commandOrControl && !isMac)
  const meta = modifiers.has('Cmd') || (commandOrControl && isMac) || modifiers.has('Super')
  const alt = modifiers.has('Alt')
  const shift = modifiers.has('Shift')

  return event.ctrlKey === ctrl && event.metaKey === meta && event.altKey === alt && event.shiftKey === shift
}
