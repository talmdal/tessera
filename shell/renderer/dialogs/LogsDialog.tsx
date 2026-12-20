import { useCallback, useEffect, useMemo, useState } from 'react'
import type { DialogProps } from '@tessera/types'
import { Alert, Box, Button, DialogActions, DialogContent, Stack, TextField, Typography } from '@tessera/ui'
import { LOG_LIST, LOG_OPEN_FOLDER } from '../../../shared/logging/types'

function describeFailure(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

export function LogsDialog({ close }: DialogProps<unknown, void>) {
  const [lines, setLines] = useState<string[]>()
  const [filter, setFilter] = useState('')
  const [failure, setFailure] = useState<string>()

  const load = useCallback(() => {
    setFailure(undefined)
    window.api.invoke<string[]>(LOG_LIST).then(
      recent => setLines(recent),
      error => setFailure(describeFailure(error))
    )
  }, [])

  useEffect(() => load(), [load])

  const visibleLines = useMemo(
    () => (lines ?? []).filter(line => line.toLowerCase().includes(filter.toLowerCase())),
    [lines, filter]
  )

  const copy = () => {
    void navigator.clipboard?.writeText(visibleLines.join('\n')).catch(error => {
      setFailure(`Could not copy the log: ${describeFailure(error)}`)
    })
  }

  const openFolder = () => {
    window.api.invoke(LOG_OPEN_FOLDER).catch(error => setFailure(describeFailure(error)))
  }

  return (
    <>
      <DialogContent dividers sx={{ minHeight: 360 }}>
        <Stack spacing={1}>
          <TextField size="small" label="Filter log" value={filter} onChange={event => setFilter(event.target.value)} />
          {failure !== undefined && <Alert severity="error">{failure}</Alert>}
          {lines !== undefined && lines.length === 0 && (
            <Typography color="text.secondary">No log entries yet.</Typography>
          )}
          {lines !== undefined && lines.length > 0 && visibleLines.length === 0 && (
            <Typography color="text.secondary">No log entries match this filter.</Typography>
          )}
          <Box
            component="pre"
            sx={{
              m: 0,
              maxHeight: '55vh',
              overflow: 'auto',
              typography: 'code',
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere'
            }}
          >
            {visibleLines.join('\n')}
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={load}>Refresh</Button>
        <Button onClick={copy} disabled={!visibleLines.length}>
          Copy
        </Button>
        <Button onClick={openFolder}>Open Logs Folder</Button>
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" onClick={() => close()}>
          Close
        </Button>
      </DialogActions>
    </>
  )
}
