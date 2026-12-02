// Tools ▸ Options ▸ General ▸ Files & Startup.
import { useState } from 'react'
import type { OptionsPageProps } from '@tessera/types'
import {
  BOOK_CHANNELS,
  validateBookOptions,
  type BookFileDialogLocation,
  type BookFilesOptions,
  type BookOptions
} from '@tessera/book-api'
import { Button, Checkbox, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@tessera/ui'

export default function FilesStartupOptionsPage({
  value,
  onChange,
  onValidityChange,
  disabled
}: OptionsPageProps<BookOptions>) {
  const [browseError, setBrowseError] = useState<string>()
  const [browsing, setBrowsing] = useState(false)
  const files = value.files

  const update = (patch: Partial<BookFilesOptions>) => {
    const next = { ...value, files: { ...files, ...patch } }
    onChange(next)
    onValidityChange(validateBookOptions(next).length === 0)
  }

  const browse = async () => {
    setBrowseError(undefined)
    setBrowsing(true)
    try {
      const chosen = await window.api.invoke<string | undefined>(BOOK_CHANNELS.chooseFolder, {
        current: files.dialogFolder,
        title: 'Choose File Dialog Folder'
      })
      if (chosen !== undefined) update({ dialogLocation: 'custom', dialogFolder: chosen })
    } catch (err) {
      setBrowseError(`The folder could not be chosen: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBrowsing(false)
    }
  }

  const changeLocation = async (location: BookFileDialogLocation) => {
    if (location === 'custom' && files.dialogFolder === null) {
      await browse()
      return
    }
    update({ dialogLocation: location })
  }

  return (
    <Stack sx={{ gap: 3, maxWidth: 620 }} data-options-page="book.options.files">
      <Stack sx={{ gap: 1.5 }}>
        <TextField
          size="small"
          select
          label="New and Open dialogs start in"
          sx={{ maxWidth: 460 }}
          value={files.dialogLocation}
          disabled={disabled || browsing}
          onChange={event => void changeLocation(event.target.value as BookFileDialogLocation)}
          helperText="The book folder follows the open book, or the most recently opened book when none is open."
          slotProps={{ htmlInput: { 'aria-label': 'New and Open dialogs start in' } }}
        >
          <MenuItem value="book">Current or most recently opened book’s folder</MenuItem>
          <MenuItem value="documents">Documents</MenuItem>
          <MenuItem value="custom">A chosen folder</MenuItem>
        </TextField>

        {files.dialogLocation === 'custom' && (
          <Typography variant="body2" sx={{ wordBreak: 'break-all' }} data-testid="file-dialog-folder">
            {files.dialogFolder}
          </Typography>
        )}
        <Button size="small" disabled={disabled || browsing} onClick={() => void browse()}>
          {browsing ? 'Choosing…' : 'Choose a folder…'}
        </Button>
        {browseError && (
          <Typography variant="body2" color="error" role="alert">
            {browseError}
          </Typography>
        )}
      </Stack>

      <FormControlLabel
        control={
          <Checkbox
            size="small"
            checked={files.reopenLastBook}
            disabled={disabled}
            onChange={event => update({ reopenLastBook: event.target.checked })}
          />
        }
        label={
          <Stack>
            <Typography variant="body2">Reopen the last book when Tessera starts</Typography>
            <Typography variant="caption" color="text.secondary">
              When off, Tessera opens the start view. Your recent books remain available.
            </Typography>
          </Stack>
        }
        sx={{ alignItems: 'flex-start', mr: 0 }}
      />
    </Stack>
  )
}
