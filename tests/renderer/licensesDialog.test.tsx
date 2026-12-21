// Help ▸ Licences…: Tessera's own licence on a tab of its own, then a tab for each licence it refers to, with its
// text once and a table of everything under it.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LICENSES_LIST, type LicenseList } from '../../shared/licenses/list'
import { LicensesDialog } from '../../shell/renderer/dialogs/LicensesDialog'

const LIST: LicenseList = {
  application: {
    name: 'Tessera',
    version: '0.1.0',
    license: 'MIT',
    copyright: 'Copyright (c) 2026 Tim Almdal',
    text: 'MIT License\n\nCopyright (c) 2026 Tim Almdal\n\nPermission is hereby granted.'
  },
  groups: [
    {
      license: 'MIT',
      text: 'MIT License\n\nPermission is hereby granted.',
      items: [{ name: 'react', kind: 'library', version: '18.3.1', copyright: 'Copyright (c) Meta' }]
    },
    {
      license: 'OFL-1.1',
      text: 'This Font Software is licensed under the OFL.',
      items: [
        { name: 'Inter', kind: 'font', copyright: 'Copyright 2016 The Inter Project Authors', from: 'Tessera Fonts' }
      ]
    },
    { items: [{ name: 'Mystery', kind: 'plugin', version: '0.0.1' }] }
  ]
}

function setup(answer: () => Promise<unknown> = async () => LIST) {
  const invoke = vi.fn(async (channel: string) => {
    if (channel !== LICENSES_LIST) throw new Error(`No answer for ${channel}`)
    return answer()
  })
  ;(window as { api?: unknown }).api = { invoke }
  const close = vi.fn()
  render(<LicensesDialog input={undefined} close={close} setBusy={vi.fn()} />)
  return { close }
}

afterEach(() => {
  delete (window as { api?: unknown }).api
})

const panel = () => screen.getByRole('tabpanel')
const rows = () =>
  within(panel())
    .getAllByRole('row')
    .slice(1)
    .map(row =>
      within(row)
        .getAllByRole('cell')
        .map(cell => cell.textContent)
    )

describe('the Licences dialog', () => {
  it('has a tab for Tessera, then one per licence by its id', async () => {
    setup()
    const tabs = await screen.findAllByRole('tab')
    expect(tabs.map(tab => tab.textContent)).toEqual(['Tessera', 'MIT', 'OFL-1.1', 'None'])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
  })

  it('shows Tessera’s own licence whole, copyright and all', async () => {
    setup()
    await screen.findAllByRole('tab')

    expect(within(panel()).getByText('Tessera is licensed under the MIT License (MIT).')).toBeInTheDocument()
    const text = within(panel()).getByLabelText('The licence of Tessera')
    expect(text.textContent).toBe('MIT License\n\nCopyright (c) 2026 Tim Almdal\n\nPermission is hereby granted.')
    expect(within(panel()).queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows a licence’s text once, and a table of what is under it', async () => {
    setup()
    await userEvent.click(await screen.findByRole('tab', { name: 'OFL-1.1' }))

    expect(within(panel()).getByRole('heading', { name: /SIL Open Font License 1.1 \(OFL-1.1\)/ })).toBeInTheDocument()
    expect(within(panel()).getByLabelText(/The text of the SIL Open Font License/).textContent).toBe(
      'This Font Software is licensed under the OFL.'
    )
    expect(rows()).toEqual([['Inter', '', 'font, from Tessera Fonts', 'Copyright 2016 The Inter Project Authors']])
  })

  it('lists plugins with no licence on a tab of their own, with no text', async () => {
    setup()
    await userEvent.click(await screen.findByRole('tab', { name: 'None' }))

    expect(within(panel()).getByRole('heading', { name: /No licence declared/ })).toBeInTheDocument()
    expect(within(panel()).queryByLabelText(/The text of/)).not.toBeInTheDocument()
    expect(rows()).toEqual([['Mystery', '0.0.1', 'plugin', '']])
  })

  it('says so when the licences cannot be read', async () => {
    setup(async () => {
      throw new Error('no list')
    })
    expect(await screen.findByText(/The licences could not be read: no list/)).toBeInTheDocument()
  })

  it('closes', async () => {
    const { close } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(close).toHaveBeenCalled()
  })
})
