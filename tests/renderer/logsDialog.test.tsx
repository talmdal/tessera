import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { LOG_LIST, LOG_OPEN_FOLDER, LOGS_DIALOG_MODULE } from '../../shared/logging/types'
import { BUILT_IN_DIALOGS } from '../../shell/renderer/dialogs/builtIns'
import { LogsDialog } from '../../shell/renderer/dialogs/LogsDialog'
import { createFakeRemote } from '../helpers/fakeBridge'

afterEach(() => {
  delete (window as any).api
})

describe('the Logs dialog', () => {
  it('is registered as a shell-owned dialog', () => {
    expect(BUILT_IN_DIALOGS[LOGS_DIALOG_MODULE]).toBe(LogsDialog)
  })

  it('loads recent entries, filters them, and opens the log folder', async () => {
    const remote = createFakeRemote({
      [LOG_LIST]: () => ['INFO [shell] Started', 'ERROR [renderer] Could not load the view'],
      [LOG_OPEN_FOLDER]: () => undefined
    })
    ;(window as any).api = remote.bridge

    render(<LogsDialog input={undefined} close={() => {}} setBusy={() => {}} />)

    await waitFor(() => expect(document.querySelector('pre')?.textContent).toContain('INFO [shell] Started'))
    await userEvent.type(screen.getByRole('textbox', { name: 'Filter log' }), 'could not load')
    expect(document.querySelector('pre')?.textContent).toContain('ERROR [renderer] Could not load the view')
    expect(document.querySelector('pre')?.textContent).not.toContain('INFO [shell] Started')

    await userEvent.click(screen.getByRole('button', { name: 'Open Logs Folder' }))
    await waitFor(() => expect(remote.bridge.invoke).toHaveBeenCalledWith(LOG_OPEN_FOLDER))
  })

  it('shows failures instead of silently hiding a failed log read', async () => {
    const remote = createFakeRemote({
      [LOG_LIST]: () => Promise.reject(new Error('disk unavailable'))
    })
    ;(window as any).api = remote.bridge

    render(<LogsDialog input={undefined} close={() => {}} setBusy={() => {}} />)

    expect(await screen.findByText('disk unavailable')).toBeInTheDocument()
  })
})
