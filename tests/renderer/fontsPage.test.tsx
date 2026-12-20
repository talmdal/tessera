// The Appearance ▸ Fonts page: the text size and each role's font, size and weight, edited as the dialog's draft.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FontSettings, FontsSnapshot, OptionsPageProps, ResolvedFont } from '@tessera/types'
import { DEFAULT_FONT_SETTINGS, SHELL_FONT_ROLES } from '../../shared/fonts/roles'
import { SHELL_OPTIONS_DEFAULTS, type ShellOptionsValue } from '../../shared/options/types'
import { PLUGINS_LIST } from '../../shared/plugins/management'
import { FontsPage } from '../../shell/renderer/options/FontsPage'
import { FontsContext } from '../../shell/renderer/theme/fontsContext'

const INTER: ResolvedFont = {
  id: 'fonts-tessera.inter',
  family: 'Inter',
  pluginId: 'fonts-tessera',
  license: 'OFL-1.1',
  copyright: 'The Inter Project Authors',
  files: [{ path: 'Inter.woff2', weight: [100, 900], url: 'tessera-plugin://fonts-tessera/fonts/Inter.woff2' }]
}
const SLAB: ResolvedFont = {
  id: 'ledger.slab',
  family: 'Ledger Slab',
  pluginId: 'ledger',
  license: 'OFL-1.1',
  copyright: 'Ledger',
  files: [
    { path: 'slab.woff2', weight: 400, url: 'tessera-plugin://ledger/slab.woff2' },
    { path: 'slab-bold.woff2', weight: 700, url: 'tessera-plugin://ledger/slab-bold.woff2' }
  ]
}
const LEDGER_ROLE = {
  id: 'ledger.cheque',
  label: 'Cheque',
  description: 'The amount written on a cheque',
  defaults: { font: { kind: 'system' as const }, size: 1.2, weight: 400 },
  lineHeight: 1.5
}

function setup({
  fonts = {},
  textScale = 1,
  local = [
    { family: 'Noto Serif', style: 'Regular' },
    { family: 'Noto Serif', style: 'Bold' }
  ]
}: { fonts?: Partial<FontSettings>; textScale?: number; local?: { family: string; style: string }[] } = {}) {
  const settings = { ...DEFAULT_FONT_SETTINGS, ...fonts }
  const snapshot: FontsSnapshot = {
    settings: DEFAULT_FONT_SETTINGS,
    roles: [...SHELL_FONT_ROLES, LEDGER_ROLE],
    fonts: [INTER, SLAB],
    textScale
  }
  const invoke = vi.fn(async (channel: string) => {
    if (channel !== PLUGINS_LIST) throw new Error(`No answer for ${channel}`)
    return [{ id: 'ledger', name: 'Ledger' }]
  })
  ;(window as { api?: unknown }).api = { invoke }
  ;(window as { queryLocalFonts?: unknown }).queryLocalFonts = vi.fn(async () => local)

  const onChange = vi.fn()
  const onValidityChange = vi.fn()
  const value: ShellOptionsValue = { ...SHELL_OPTIONS_DEFAULTS, fonts: settings }
  const props: OptionsPageProps<ShellOptionsValue> = {
    value,
    defaults: SHELL_OPTIONS_DEFAULTS,
    onChange,
    onValidityChange,
    disabled: false
  }
  render(
    <FontsContext.Provider value={snapshot}>
      <FontsPage {...props} />
    </FontsContext.Provider>
  )
  /** The fonts the page last asked to store. */
  const stored = (): FontSettings => (onChange.mock.lastCall![0] as ShellOptionsValue).fonts
  return { onChange, onValidityChange, stored }
}

afterEach(() => {
  delete (window as { api?: unknown }).api
  delete (window as { queryLocalFonts?: unknown }).queryLocalFonts
})

const field = (name: string) => screen.getByRole('spinbutton', { name }) as HTMLInputElement
const combo = (name: string) => screen.getByRole('combobox', { name }) as HTMLInputElement

describe('the Fonts page: the text size', () => {
  it('shows the base size and changes it', async () => {
    const { stored } = setup()
    expect(field('Text size').value).toBe('13')

    await userEvent.clear(field('Text size'))
    await userEvent.type(field('Text size'), '16')

    expect(stored().baseSize).toBe(16)
  })

  it('says what the system text size makes of it while it is followed', () => {
    setup({ textScale: 1.25 })
    expect(screen.getByText(/The system text size is 125%, so text is shown at 16.3 px/)).toBeInTheDocument()
  })

  it('stops following the system text size', async () => {
    const { stored } = setup({ textScale: 1.25 })
    await userEvent.click(screen.getByRole('checkbox', { name: 'Follow the system text size' }))
    expect(stored().followSystemTextSize).toBe(false)
  })
})

describe('the Fonts page: the roles', () => {
  it('lists the shell’s roles, then a plugin’s under its name', async () => {
    setup()
    const table = screen.getByRole('table', { name: 'Font roles' })
    expect(within(table).getByText('Register')).toBeInTheDocument()
    await waitFor(() => expect(within(table).getByText('From Ledger')).toBeInTheDocument())
    expect(within(table).getByText('Cheque')).toBeInTheDocument()
  })

  it('shows sizes in pixels and stores them relative to the text size', async () => {
    const { stored } = setup()
    expect(field('Title size').value).toBe('18.6') // 13 × 1.43

    await userEvent.clear(field('Title size'))
    await userEvent.type(field('Title size'), '26')

    expect(stored().roles).toEqual({ title: { size: 2 } })
  })

  it('marks a size out of bounds and gates Apply, until it is put right', async () => {
    const { onValidityChange } = setup()
    await userEvent.clear(field('Body size'))
    await userEvent.type(field('Body size'), '99')

    expect(screen.getByText('6.5–32.5 px')).toBeInTheDocument()
    await waitFor(() => expect(onValidityChange).toHaveBeenLastCalledWith(false))

    await userEvent.clear(field('Body size'))
    await userEvent.type(field('Body size'), '14')
    await waitFor(() => expect(onValidityChange).toHaveBeenLastCalledWith(true))
  })

  it('offers the system font, the bundled and plugin fonts, and the installed ones, each in its own face', async () => {
    const { stored } = setup()
    await userEvent.click(combo('Body font'))

    const list = await screen.findByRole('listbox')
    await within(list).findByText('Noto Serif') // listed once the installed fonts are read
    expect(within(list).getByText('System default')).toBeInTheDocument()
    expect(within(list).getByText('Bundled with Tessera')).toBeInTheDocument()
    expect(within(list).getByText('From Ledger')).toBeInTheDocument()
    expect(within(list).getByText('Installed')).toBeInTheDocument()
    expect(within(list).getByRole('option', { name: 'Inter' }).style.fontFamily).toMatch(/^"fonts-tessera.inter"/)

    await userEvent.click(within(list).getByRole('option', { name: 'Inter' }))
    expect(stored().roles).toEqual({ body: { font: { kind: 'contributed', id: 'fonts-tessera.inter' } } })
  })

  it('offers the weights the role’s font has', async () => {
    setup({ fonts: { roles: { heading: { font: { kind: 'contributed', id: 'ledger.slab' } } } } })
    await userEvent.click(combo('Heading weight'))

    const weights = within(await screen.findByRole('listbox')).getAllByRole('option')
    // The slab's two files, and the heading's own weight, which the browser shows as near as it can.
    expect(weights.map(option => option.textContent)).toEqual(['400 · Regular', '600 · Semibold', '700 · Bold'])
  })

  it('stores a weight', async () => {
    const { stored } = setup()
    await userEvent.click(combo('Menu weight'))
    await userEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: '300 · Light' }))
    expect(stored().roles).toEqual({ menu: { weight: 300 } })
  })

  it('keeps a font that is gone, marked missing', () => {
    setup({ fonts: { roles: { code: { font: { kind: 'contributed', id: 'gone.mono' } } } } })
    expect(combo('Code font').value).toBe('gone.mono (missing)')
  })

  it('lists no installed fonts where the system cannot say what they are', async () => {
    setup()
    delete (window as { queryLocalFonts?: unknown }).queryLocalFonts
    await userEvent.click(combo('Body font'))

    const list = await screen.findByRole('listbox')
    await waitFor(() => expect(within(list).queryByText('Installed')).not.toBeInTheDocument())
    expect(within(list).getByText('Inter')).toBeInTheDocument()
  })
})

describe('the Fonts page: the preview', () => {
  it('is one picture of the draft’s roles', () => {
    setup({ fonts: { baseSize: 20, roles: { code: { font: { kind: 'installed', family: 'Fira Code' } } } } })
    const preview = screen.getByRole('img', { name: /A sample of the roles/ })

    expect(preview).toHaveAttribute('inert')
    expect(getComputedStyle(within(preview).getByText('Chequing')).fontSize).toBe('20px')
    expect(getComputedStyle(within(preview).getByText(/ledger.balance/)).fontFamily).toMatch(/^"Fira Code"/)
  })
})
