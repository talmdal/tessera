// shell/renderer/dialogs/LicensesDialog.tsx — Help ▸ Licences…: a tab for Tessera's own licence, as written, then a
// tab for each licence of what it ships, named by its id: the licence's text once, and a table of everything under
// it — plugins, fonts and libraries — each with its copyright line.
import { useEffect, useState, type ReactNode } from 'react'
import type { DialogProps } from '@tessera/types'
import {
  Alert,
  Box,
  Button,
  DialogActions,
  DialogContent,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Typography
} from '@tessera/ui'
import {
  LICENSES_LIST,
  type ApplicationLicense,
  type LicenseGroup,
  type LicenseItem,
  type LicenseList
} from '../../../shared/licenses/list'
import { Loading } from '../Loading'

/** The names of the licences Tessera is likely to meet; any other shows its id. */
const LICENSE_NAMES: Readonly<Record<string, string>> = {
  MIT: 'MIT License',
  ISC: 'ISC License',
  '0BSD': 'BSD Zero Clause License',
  'BSD-2-Clause': 'BSD 2-Clause License',
  'BSD-3-Clause': 'BSD 3-Clause License',
  'Apache-2.0': 'Apache License 2.0',
  'CC0-1.0': 'Creative Commons Zero 1.0',
  'OFL-1.1': 'SIL Open Font License 1.1'
}

export const licenseTitle = (license: string | undefined) =>
  license === undefined
    ? 'No licence declared'
    : LICENSE_NAMES[license]
      ? `${LICENSE_NAMES[license]} (${license})`
      : license

/** A tab's label: the licence's id, or "None" for plugins that declare no licence. */
const tabLabel = (group: LicenseGroup) => group.license ?? 'None'

export function LicensesDialog({ close }: DialogProps<unknown, void>) {
  const [list, setList] = useState<LicenseList>()
  const [failure, setFailure] = useState<string>()
  const [tab, setTab] = useState(0)

  useEffect(() => {
    window.api.invoke<LicenseList>(LICENSES_LIST).then(setList, error => {
      setFailure(error instanceof Error ? error.message : String(error))
    })
  }, [])

  const tabs: { label: string; panel: () => ReactNode }[] = list
    ? [
        ...(list.application
          ? [{ label: list.application.name, panel: () => <ApplicationPanel application={list.application!} /> }]
          : []),
        ...list.groups.map(group => ({ label: tabLabel(group), panel: () => <GroupPanel group={group} /> }))
      ]
    : []
  const current = Math.min(tab, Math.max(tabs.length - 1, 0))

  return (
    <>
      <DialogContent dividers sx={{ height: '70vh', display: 'flex', flexDirection: 'column', gap: 1.5, p: 0 }}>
        {failure !== undefined && (
          <Alert severity="error" sx={{ m: 2 }}>
            The licences could not be read: {failure}
          </Alert>
        )}
        {failure === undefined && !list && <Loading>Loading…</Loading>}
        {tabs.length > 0 && (
          <>
            <Tabs
              value={current}
              onChange={(_event, index: number) => setTab(index)}
              variant="scrollable"
              scrollButtons="auto"
              aria-label="Licences"
              sx={{ borderBottom: 1, borderColor: 'divider', flex: 'none', px: 1 }}
            >
              {tabs.map(({ label }, index) => (
                <Tab key={label} label={label} id={`licences-tab-${index}`} aria-controls={`licences-panel-${index}`} />
              ))}
            </Tabs>
            <Box
              role="tabpanel"
              id={`licences-panel-${current}`}
              aria-labelledby={`licences-tab-${current}`}
              sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 1.5, px: 3, pb: 2 }}
            >
              {tabs[current].panel()}
            </Box>
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="contained" onClick={() => close()}>
          Close
        </Button>
      </DialogActions>
    </>
  )
}

/** A licence's text: scrolled on its own, and reachable from the keyboard so it can be scrolled. */
function LicenseText({ text, label, grow }: { text: string; label: string; grow?: boolean }) {
  return (
    <Box
      component="pre"
      tabIndex={0}
      aria-label={label}
      sx={{
        m: 0,
        p: 1.5,
        overflow: 'auto',
        typography: 'code',
        whiteSpace: 'pre-wrap',
        border: 1,
        borderColor: 'divider',
        borderRadius: 1,
        ...(grow ? { flex: 1, minHeight: 0 } : { flex: 'none', maxHeight: '35%' })
      }}
    >
      {text}
    </Box>
  )
}

/** Tessera's own licence: not referred to, but the one it is under, whole. */
function ApplicationPanel({ application }: { application: ApplicationLicense }) {
  return (
    <>
      <Stack spacing={0.5} sx={{ flex: 'none' }}>
        <Typography variant="heading" component="h3">
          {application.name}
          {application.version && (
            <Typography component="span" variant="caption" color="text.secondary">
              {' '}
              {application.version}
            </Typography>
          )}
        </Typography>
        {application.license && (
          <Typography variant="body">
            {application.name} is licensed under the {licenseTitle(application.license)}.
          </Typography>
        )}
      </Stack>
      {application.text !== undefined ? (
        <LicenseText text={application.text} label={`The licence of ${application.name}`} grow />
      ) : (
        <Alert severity="warning">The licence text could not be read.</Alert>
      )}
    </>
  )
}

const kindOf = (item: LicenseItem) => (item.from ? `${item.kind}, from ${item.from}` : item.kind)

/** A licence: its text once, then everything under it. */
function GroupPanel({ group }: { group: LicenseGroup }) {
  const title = licenseTitle(group.license)
  return (
    <>
      <Typography variant="heading" component="h3" sx={{ flex: 'none' }}>
        {title}{' '}
        <Typography component="span" variant="caption" color="text.secondary">
          · {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
        </Typography>
      </Typography>
      {group.text !== undefined && <LicenseText text={group.text} label={`The text of the ${title}`} />}
      <TableContainer sx={{ flex: 1, minHeight: 0 }}>
        <Table size="small" stickyHeader aria-label={`Under the ${title}`}>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Version</TableCell>
              <TableCell>Kind</TableCell>
              <TableCell>Copyright</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {group.items.map(item => (
              <TableRow key={`${item.kind}:${item.name}:${item.version ?? ''}:${item.from ?? ''}`}>
                <TableCell>{item.name}</TableCell>
                <TableCell>{item.version}</TableCell>
                <TableCell>{kindOf(item)}</TableCell>
                <TableCell sx={{ whiteSpace: 'pre-line' }}>{item.copyright}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </>
  )
}
