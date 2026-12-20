import { useEffect, useMemo, useState } from 'react'
import { Box, Button, Divider, Menu, MenuItem, Typography } from '@tessera/ui'
import type { MenuNode, SubmenuNode } from '../../../shared/menus/types'
import { useLayoutActions } from '../state/ShellState'
import { useMenuBar } from './MenuBarProvider'

interface OpenMenu {
  id: string
  anchor: HTMLElement
}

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

  const close = () => setOpen(null)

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
              setOpen(current => (current?.id === menu.id ? null : { id: menu.id, anchor: event.currentTarget }))
            }
            onKeyDown={event => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setOpen({ id: menu.id, anchor: event.currentTarget })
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
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            transformOrigin={{ vertical: 'top', horizontal: 'left' }}
            slotProps={{ list: { 'aria-label': `${displayLabel(menu.label)} menu` } }}
          >
            {menu.children.map((node, index) => (
              <MenuEntry
                key={node.type === 'separator' ? `${menu.id}-separator-${index}` : node.id}
                node={node}
                enabledCommands={enabledCommands}
                execute={execute}
                close={close}
              />
            ))}
          </Menu>
        </div>
      ))}
    </Box>
  )
}

function MenuEntry({
  node,
  enabledCommands,
  execute,
  close
}: {
  node: MenuNode
  enabledCommands: Record<string, boolean>
  execute(command: string): void
  close(): void
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)

  if (node.type === 'separator') return <Divider component="li" />

  if (node.type === 'submenu') {
    return (
      <>
        <MenuItem
          aria-haspopup="menu"
          aria-expanded={Boolean(anchor)}
          onMouseEnter={event => setAnchor(event.currentTarget)}
          onClick={event => setAnchor(event.currentTarget)}
          onKeyDown={event => {
            if (event.key === 'ArrowRight') {
              event.preventDefault()
              setAnchor(event.currentTarget)
            } else if (event.key === 'ArrowLeft' && anchor) {
              event.preventDefault()
              setAnchor(null)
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
          anchorEl={anchor}
          open={Boolean(anchor)}
          onClose={() => setAnchor(null)}
          anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'left' }}
          slotProps={{ list: { 'aria-label': `${displayLabel(node.label)} submenu` } }}
        >
          {node.children.map((child, index) => (
            <MenuEntry
              key={child.type === 'separator' ? `${node.id}-separator-${index}` : child.id}
              node={child}
              enabledCommands={enabledCommands}
              execute={execute}
              close={close}
            />
          ))}
        </Menu>
      </>
    )
  }

  const enabled = enabledCommands[node.command] === true
  return (
    <MenuItem
      disabled={!enabled}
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
