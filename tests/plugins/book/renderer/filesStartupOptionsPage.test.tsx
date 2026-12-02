import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BOOK_CHANNELS, BOOK_OPTIONS_DEFAULTS, type BookOptions } from '@tessera/book-api'
import FilesStartupOptionsPage from '../../../../plugins/book/src/renderer/FilesStartupOptionsPage'
import { createFakeRemote } from '../../../helpers/fakeBridge'

function setup() {
  const remote = createFakeRemote({})
  remote.bridge.invoke.mockImplementation(async (channel: string) => {
    if (channel === BOOK_CHANNELS.chooseFolder) return '/media/kim/Books'
    throw new Error(`No answer for ${channel}`)
  })
  ;(window as any).api = remote.bridge
  const onChange = vi.fn()
  const onValidityChange = vi.fn()

  function Host() {
    const [value, setValue] = useState<BookOptions>(BOOK_OPTIONS_DEFAULTS)
    return (
      <FilesStartupOptionsPage
        value={value}
        defaults={BOOK_OPTIONS_DEFAULTS}
        disabled={false}
        onChange={next => {
          onChange(next)
          setValue(next)
        }}
        onValidityChange={onValidityChange}
      />
    )
  }
  render(<Host />)
  return { onChange, onValidityChange, remote }
}

afterEach(() => {
  delete (window as any).api
})

describe('Files & Startup options', () => {
  it('lets the user choose a custom file-dialog folder and disable reopening the last book', async () => {
    const user = userEvent.setup()
    const { onChange, onValidityChange, remote } = setup()

    await user.click(screen.getByRole('button', { name: 'Choose a folder…' }))

    expect(remote.bridge.invoke).toHaveBeenCalledWith(
      BOOK_CHANNELS.chooseFolder,
      expect.objectContaining({ title: 'Choose File Dialog Folder' })
    )
    expect(onChange.mock.calls.at(-1)?.[0]).toMatchObject({
      files: { dialogLocation: 'custom', dialogFolder: '/media/kim/Books' }
    })
    expect(onValidityChange).toHaveBeenLastCalledWith(true)
    expect(screen.getByTestId('file-dialog-folder')).toHaveTextContent('/media/kim/Books')

    await user.click(screen.getByRole('checkbox', { name: /Reopen the last book/ }))

    expect(onChange.mock.calls.at(-1)?.[0]).toMatchObject({ files: { reopenLastBook: false } })
    expect(onValidityChange).toHaveBeenLastCalledWith(true)
  })

  it('keeps the existing book-folder default until the user applies another choice', async () => {
    const user = userEvent.setup()
    const { onChange } = setup()

    await user.click(screen.getByRole('combobox', { name: 'New and Open dialogs start in' }))
    await user.click(screen.getByRole('option', { name: 'Documents' }))

    expect(onChange.mock.calls.at(-1)?.[0]).toMatchObject({
      files: { dialogLocation: 'documents', dialogFolder: null, reopenLastBook: true }
    })
  })
})
