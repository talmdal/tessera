import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ManagedPlugin } from '../../shared/plugins/management'
import { PLUGINS_LIST } from '../../shared/plugins/management'
import { PluginsPage } from '../../shell/renderer/options/PluginsPage'
import { useState } from 'react'

const initialPlugins: ManagedPlugin[] = [
  {
    id: 'theme-tessera',
    name: 'Tessera Theme',
    version: '1.0.0',
    origin: 'bundled',
    enabledByDefault: true,
    enabled: true,
    active: true,
    nonDisableable: true
  },
  {
    id: 'csv',
    name: 'CSV Import',
    version: '1.0.0',
    enabledByDefault: true,
    enabled: true,
    active: true,
    nonDisableable: false
  },
  {
    id: 'dev-tools',
    name: 'Development Tools',
    version: '1.0.0',
    enabledByDefault: false,
    enabled: false,
    active: false,
    nonDisableable: false
  },
  {
    id: 'storage-sqlite',
    name: 'SQLite',
    version: '1.0.0',
    enabledByDefault: true,
    enabled: true,
    active: true,
    nonDisableable: false,
    serviceLocks: ['storage.engine']
  },
  {
    id: 'storage-loki',
    name: 'LokiJS',
    version: '1.0.0',
    enabledByDefault: true,
    enabled: false,
    active: false,
    nonDisableable: false,
    serviceConflicts: [{ serviceId: 'storage.engine', providerId: 'storage-sqlite', providerName: 'SQLite' }]
  }
]

function Harness({ onChange }: { onChange?: (value: string[]) => void }) {
  const [value, setValue] = useState(['theme-tessera', 'csv', 'storage-sqlite'])
  const change = (next: string[]) => {
    onChange?.(next)
    setValue(next)
  }
  return (
    <PluginsPage
      value={value}
      defaults={['theme-tessera', 'csv', 'storage-sqlite']}
      onChange={change}
      onValidityChange={() => {}}
      disabled={false}
    />
  )
}

function setup(onChange?: (value: string[]) => void) {
  const invoke = vi.fn(async (channel: string) => {
    if (channel === PLUGINS_LIST) return initialPlugins
    throw new Error(`Unexpected channel ${channel}`)
  })
  ;(window as { api?: unknown }).api = { invoke, on: vi.fn(() => () => {}) }
  render(<Harness onChange={onChange} />)
  return { invoke }
}

afterEach(() => {
  delete (window as { api?: unknown }).api
})

describe('the Plugins page', () => {
  it('lists staged selections and makes bundled non-disableable plugins unselectable', async () => {
    setup()
    const activeList = await screen.findByRole('list', { name: 'Active plugins' })
    const availableList = screen.getByRole('list', { name: 'Available plugins' })

    expect(within(activeList).getByRole('button', { name: /Tessera Theme/ })).toHaveAttribute('aria-disabled', 'true')
    expect(within(activeList).getByText(/Built in · cannot be disabled/)).toBeInTheDocument()
    expect(within(availableList).getByRole('button', { name: /Development Tools/ })).toBeInTheDocument()
  })

  it('stages an enable without changing plugin state or calling management IPC', async () => {
    const onChange = vi.fn()
    const { invoke } = setup(onChange)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: /Development Tools/ }))
    await user.click(screen.getByRole('button', { name: 'Enable' }))

    expect(onChange).toHaveBeenCalledWith(['theme-tessera', 'csv', 'storage-sqlite', 'dev-tools'])
    expect(await screen.findByRole('list', { name: 'Active plugins' })).toHaveTextContent('Development Tools')
    expect(invoke.mock.calls.map(([channel]) => channel)).toEqual([PLUGINS_LIST])
  })

  it('blocks selection changes between competing providers of an active service', async () => {
    setup()
    const activeList = await screen.findByRole('list', { name: 'Active plugins' })
    const availableList = screen.getByRole('list', { name: 'Available plugins' })

    expect(within(activeList).getByRole('button', { name: /SQLite/ })).toHaveAttribute('aria-disabled', 'true')
    expect(within(activeList).getByText(/Provider locked in Options: storage.engine/)).toBeInTheDocument()
    expect(within(availableList).getByRole('button', { name: /LokiJS/ })).toHaveAttribute('aria-disabled', 'true')
    expect(within(availableList).getByText(/Blocked: SQLite provides storage.engine/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enable' })).toBeDisabled()
  })

  it('stages disabling only after selection and the Disable button', async () => {
    const onChange = vi.fn()
    setup(onChange)
    const user = userEvent.setup()
    const activeList = await screen.findByRole('list', { name: 'Active plugins' })

    await user.click(within(activeList).getByRole('button', { name: /CSV Import/ }))
    await user.click(screen.getByRole('button', { name: 'Disable' }))

    expect(onChange).toHaveBeenCalledWith(['theme-tessera', 'storage-sqlite'])
  })
})
