// shell/renderer/options/FontsPage.tsx
//
// The options dialog's Appearance ▸ Fonts page: the text size every role is relative to, and each role's font,
// size and weight. It edits the `fonts` branch of the shell's options; Appearance edits `appearance`. Nothing
// applies before Apply or OK, so a preview shows the draft in the roles it changes. See docs/font-roles-design.md.
//
// This page is where fonts are chosen, so it is one of the few places allowed to name a font family: each font in
// the picker is drawn in its own face.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FontChoice, FontRoleDescriptor, FontsSnapshot, OptionsPageProps, ResolvedFont } from '@tessera/types'
import {
  Autocomplete,
  Box,
  Checkbox,
  FormControlLabel,
  InputAdornment,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography
} from '@tessera/ui'
import { createRendererLogger } from '@tessera/types'
import { DEFAULT_FONT_SETTINGS, FONT_LIMITS } from '../../../shared/fonts/roles'
import { fontFamilyFor, fontRoleDescriptors, roleStyles } from '../../../shared/fonts/roleStyles'
import type { RoleStyle } from '../../../shared/fonts/roleStyles'
import type { ShellOptionsValue } from '../../../shared/options/types'
import { PLUGINS_LIST } from '../../../shared/plugins/management'
import type { ManagedPlugin } from '../../../shared/plugins/management'
import { useWindowFonts } from '../theme/fontsContext'
import {
  ALL_WEIGHTS,
  WEIGHT_NAMES,
  installedFamilies,
  parseNumber,
  pixelBounds,
  ratioFor,
  sameChoice,
  shownPixels,
  weightsOf,
  withRoleSetting
} from './fontChoices'
import type { InstalledFamily, LocalFace } from './fontChoices'

const log = createRendererLogger('renderer.options')

/** The plugin whose fonts ship with Tessera: its fonts are "Bundled with Tessera", not "From Tessera Fonts". */
const BUNDLED_FONTS_PLUGIN = 'fonts-tessera'

/** The shell's own roles have plain ids; a plugin's are prefixed with its id. */
const pluginOf = (role: FontRoleDescriptor) => (role.id.includes('.') ? role.id.split('.')[0] : undefined)

type Installed =
  { state: 'idle' } | { state: 'loading' } | { state: 'ready'; families: InstalledFamily[] } | { state: 'unavailable' }

/**
 * The installed fonts, through the Local Font Access API. Electron grants `local-fonts` by default, and Tessera's
 * pages are secure contexts, so no prompt is shown. Asked for only when a picker opens, since it lists every face.
 */
async function queryInstalled(): Promise<InstalledFamily[] | undefined> {
  const query = (window as { queryLocalFonts?: () => Promise<LocalFace[]> }).queryLocalFonts
  if (typeof query !== 'function') return undefined
  return installedFamilies(await query.call(window))
}

export function FontsPage({ value, onChange, onValidityChange, disabled }: OptionsPageProps<ShellOptionsValue>) {
  const windowFonts = useWindowFonts()
  const settings = value.fonts ?? DEFAULT_FONT_SETTINGS
  // The draft as the window would show it: the window's roles, fonts and system text scale, with the page's settings.
  const draft: FontsSnapshot = useMemo(
    () => ({ roles: [], fonts: [], textScale: 1, ...windowFonts, settings }),
    [windowFonts, settings]
  )
  const styles = useMemo(() => roleStyles(draft), [draft])
  const roles = useMemo(() => fontRoleDescriptors(draft), [draft])

  const [pluginNames, setPluginNames] = useState<Record<string, string>>({})
  useEffect(() => {
    let live = true
    window.api.invoke<ManagedPlugin[]>(PLUGINS_LIST).then(
      plugins => live && setPluginNames(Object.fromEntries(plugins.map(p => [p.id, p.name]))),
      err => log.warn(`[options] Could not read the plugins, for their names: ${String(err)}`)
    )
    return () => {
      live = false
    }
  }, [])
  const pluginName = (id: string) => pluginNames[id] ?? id

  const [installed, setInstalled] = useState<Installed>({ state: 'idle' })
  const loadInstalled = useCallback(() => {
    if (installed.state !== 'idle') return
    setInstalled({ state: 'loading' })
    queryInstalled().then(
      families => setInstalled(families ? { state: 'ready', families } : { state: 'unavailable' }),
      err => {
        log.warn(`[options] Could not list the installed fonts: ${String(err)}`)
        setInstalled({ state: 'unavailable' })
      }
    )
  }, [installed.state])

  // The fields holding something that is not a size, which gate Apply and OK.
  const [invalid, setInvalid] = useState<ReadonlySet<string>>(new Set())
  const report = useCallback((field: string, valid: boolean) => {
    setInvalid(current => {
      if (valid !== current.has(field)) return current
      const next = new Set(current)
      if (valid) next.delete(field)
      else next.add(field)
      return next
    })
  }, [])
  // Reported when the page's validity changes, not whenever the dialog hands over a new callback.
  const reportValidity = useRef(onValidityChange)
  reportValidity.current = onValidityChange
  const valid = invalid.size === 0
  useEffect(() => reportValidity.current(valid), [valid])

  const setSettings = (next: typeof settings) => onChange({ ...value, fonts: next })
  const setRole = (role: FontRoleDescriptor, change: Parameters<typeof withRoleSetting>[2]) =>
    setSettings(withRoleSetting(settings, role, change))

  const scale = windowFonts?.textScale ?? 1
  const base = styles.baseSize
  const groups = groupRoles(roles)

  return (
    <Stack spacing={2.5}>
      <Stack spacing={1}>
        <Typography variant="heading" component="h4">
          Text size
        </Typography>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <NumberField
            field="baseSize"
            label="Text size"
            value={settings.baseSize}
            bounds={FONT_LIMITS.baseSize}
            step={1}
            disabled={disabled}
            report={report}
            onValue={px => setSettings({ ...settings, baseSize: px })}
          />
          <FormControlLabel
            control={
              <Checkbox
                checked={settings.followSystemTextSize}
                disabled={disabled}
                onChange={event => setSettings({ ...settings, followSystemTextSize: event.target.checked })}
              />
            }
            label="Follow the system text size"
          />
        </Stack>
        <Typography variant="caption" color="text.secondary">
          Every role is sized relative to this.{' '}
          {settings.followSystemTextSize
            ? scale === 1
              ? 'The system text size is 100%, so text is shown at this size.'
              : `The system text size is ${Math.round(scale * 100)}%, so text is shown at ${shownPixels(base)} px.`
            : 'The system text size is ignored.'}
        </Typography>
      </Stack>

      <Stack spacing={1}>
        <Typography variant="heading" component="h4">
          Roles
        </Typography>
        <Table size="small" aria-label="Font roles">
          <TableHead>
            <TableRow>
              <TableCell>Role</TableCell>
              <TableCell sx={{ width: '32%' }}>Font</TableCell>
              <TableCell sx={{ width: '7.5rem' }}>Size</TableCell>
              <TableCell sx={{ width: '9.5rem' }}>Weight</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {groups.map(({ plugin, roles: members }) => [
              plugin !== undefined && (
                <TableRow key={`plugin:${plugin}`}>
                  <TableCell colSpan={4}>
                    <Typography variant="label" color="text.secondary">
                      From {pluginName(plugin)}
                    </Typography>
                  </TableCell>
                </TableRow>
              ),
              ...members.map(role => {
                const setting = settings.roles[role.id] ?? {}
                const font = setting.font ?? role.defaults.font
                const size = setting.size ?? role.defaults.size
                const weight = setting.weight ?? role.defaults.weight
                const bounds = pixelBounds(base)
                return (
                  <TableRow key={role.id}>
                    <TableCell>
                      <Typography variant="body" component="div">
                        {role.label}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {role.description}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <FontPicker
                        role={role}
                        value={font}
                        fonts={draft.fonts}
                        installed={installed}
                        onOpen={loadInstalled}
                        pluginName={pluginName}
                        disabled={disabled}
                        onValue={choice => setRole(role, { font: choice })}
                      />
                    </TableCell>
                    <TableCell>
                      <NumberField
                        field={`size:${role.id}`}
                        label={`${role.label} size`}
                        value={shownPixels(base * size)}
                        bounds={bounds}
                        step={0.5}
                        disabled={disabled}
                        report={report}
                        onValue={px => {
                          const ratio = ratioFor(px, base)
                          if (ratio !== undefined) setRole(role, { size: ratio })
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        select
                        size="small"
                        fullWidth
                        value={weight}
                        disabled={disabled}
                        slotProps={{ htmlInput: { 'aria-label': `${role.label} weight` } }}
                        onChange={event => setRole(role, { weight: Number(event.target.value) })}
                      >
                        {weightsFor(font, weight, draft.fonts, installed).map(w => (
                          <MenuItem key={w} value={w}>
                            {w} · {WEIGHT_NAMES[w] ?? w}
                          </MenuItem>
                        ))}
                      </TextField>
                    </TableCell>
                  </TableRow>
                )
              })
            ])}
          </TableBody>
        </Table>
      </Stack>

      <Stack spacing={1}>
        <Typography variant="heading" component="h4">
          Preview
        </Typography>
        <FontsPreview roles={styles.roles} />
      </Stack>
    </Stack>
  )
}

/** The shell's roles first, then each plugin's under its name, in the order the window has them. */
function groupRoles(roles: readonly FontRoleDescriptor[]) {
  const groups: { plugin?: string; roles: FontRoleDescriptor[] }[] = []
  for (const role of roles) {
    const plugin = pluginOf(role)
    const group = groups.find(g => g.plugin === plugin)
    if (group) group.roles.push(role)
    else groups.push({ plugin, roles: [role] })
  }
  return groups.sort((a, b) => (a.plugin === undefined ? -1 : b.plugin === undefined ? 1 : 0))
}

/** The weights a role can be given in a font: what its files or faces have, and always the one it has now. */
function weightsFor(font: FontChoice, current: number, fonts: readonly ResolvedFont[], installed: Installed): number[] {
  let weights: readonly number[] = ALL_WEIGHTS
  if (font.kind === 'contributed') {
    const contributed = fonts.find(f => f.id === font.id)
    if (contributed) weights = weightsOf(contributed)
  } else if (font.kind === 'installed' && installed.state === 'ready') {
    const family = installed.families.find(f => f.family === font.family)
    if (family && family.weights.length > 0) weights = family.weights
  }
  return [...new Set([...weights, current])].sort((a, b) => a - b)
}

/**
 * A number field that keeps what the user typed until it is a number in bounds, then hands it on. Anything else
 * marks the field invalid, which gates Apply and OK, and is put back to the value when it changes from outside —
 * Restore Defaults, say.
 */
function NumberField({
  field,
  label,
  value,
  bounds,
  step,
  disabled,
  report,
  onValue
}: {
  field: string
  label: string
  value: number
  bounds: { min: number; max: number }
  step: number
  disabled: boolean
  report(field: string, valid: boolean): void
  onValue(px: number): void
}) {
  const [text, setText] = useState<string>()
  const accepted = (input: string) => {
    const px = parseNumber(input)
    return px !== undefined && px >= bounds.min && px <= bounds.max ? px : undefined
  }
  const valid = text === undefined || accepted(text) !== undefined

  // A value from outside (not the one just typed) replaces whatever is in the field.
  const typed = useRef<number>()
  useEffect(() => {
    if (typed.current !== value) setText(undefined)
    typed.current = undefined
  }, [value])

  useEffect(() => report(field, valid), [field, valid, report])
  useEffect(() => () => report(field, true), [field, report])

  return (
    <TextField
      size="small"
      type="number"
      value={text ?? String(value)}
      disabled={disabled}
      error={!valid}
      helperText={valid ? undefined : `${bounds.min}–${bounds.max} px`}
      onChange={event => {
        setText(event.target.value)
        const px = accepted(event.target.value)
        if (px !== undefined && px !== value) {
          typed.current = px
          onValue(px)
        }
      }}
      onBlur={() => {
        if (valid) setText(undefined)
      }}
      slotProps={{
        htmlInput: { 'aria-label': label, min: bounds.min, max: bounds.max, step },
        input: { endAdornment: <InputAdornment position="end">px</InputAdornment> }
      }}
      sx={{ width: '7rem' }}
    />
  )
}

interface FontOption {
  key: string
  label: string
  group: string
  choice: FontChoice
  /** The CSS family the option is drawn in: the font itself. */
  family: string
}

const GROUP_ORDER = ['System', 'Bundled with Tessera', 'From plugins', 'Installed']
const groupRank = (group: string) => {
  const rank = GROUP_ORDER.indexOf(group)
  return rank >= 0 ? rank : group.startsWith('From ') ? 2 : 4
}

function FontPicker({
  role,
  value,
  fonts,
  installed,
  onOpen,
  pluginName,
  disabled,
  onValue
}: {
  role: FontRoleDescriptor
  value: FontChoice
  fonts: readonly ResolvedFont[]
  installed: Installed
  onOpen(): void
  pluginName(id: string): string
  disabled: boolean
  onValue(choice: FontChoice): void
}) {
  const monospace = role.features?.monospace === true
  const options = useMemo(() => {
    const system: FontOption = {
      key: 'system',
      label: monospace ? 'System monospace' : 'System default',
      group: 'System',
      choice: { kind: 'system' },
      family: fontFamilyFor({ kind: 'system' }, monospace, fonts)
    }
    // A role that wants monospace lists the monospace fonts first; the others list them last.
    const rank = (font: ResolvedFont) => ((font.monospace === true) === monospace ? 0 : 1)
    const contributed = [...fonts]
      .sort((a, b) => rank(a) - rank(b))
      .map((font): FontOption => ({
        key: `contributed:${font.id}`,
        label: font.family,
        group: font.pluginId === BUNDLED_FONTS_PLUGIN ? 'Bundled with Tessera' : `From ${pluginName(font.pluginId)}`,
        choice: { kind: 'contributed', id: font.id },
        family: fontFamilyFor({ kind: 'contributed', id: font.id }, monospace, fonts)
      }))
    const local =
      installed.state === 'ready'
        ? installed.families.map(({ family }): FontOption => ({
            key: `installed:${family}`,
            label: family,
            group: 'Installed',
            choice: { kind: 'installed', family },
            family: fontFamilyFor({ kind: 'installed', family }, monospace, fonts)
          }))
        : []
    return [system, ...contributed, ...local].sort((a, b) => groupRank(a.group) - groupRank(b.group))
  }, [monospace, fonts, installed, pluginName])

  // The chosen font, even when it is not on offer: a plugin's that is gone, or an installed one not yet listed.
  const selected = options.find(option => sameChoice(option.choice, value)) ?? optionFor(value, monospace, fonts)

  return (
    <Autocomplete<FontOption, false, true>
      size="small"
      disableClearable
      options={options.some(o => o.key === selected.key) ? options : [selected, ...options]}
      value={selected}
      groupBy={option => option.group}
      getOptionLabel={option => option.label}
      isOptionEqualToValue={(option, chosen) => option.key === chosen.key}
      loading={installed.state === 'loading'}
      loadingText="Listing the installed fonts…"
      onOpen={onOpen}
      disabled={disabled}
      onChange={(_event, option) => onValue(option.choice)}
      renderOption={({ key, ...props }, option) => (
        <li key={key} {...props} style={{ fontFamily: option.family }}>
          {option.label}
        </li>
      )}
      renderInput={params => (
        <TextField
          {...params}
          slotProps={{
            ...params.slotProps,
            htmlInput: { ...params.slotProps.htmlInput, 'aria-label': `${role.label} font` }
          }}
          sx={{ '& input': { fontFamily: selected.family } }}
        />
      )}
    />
  )
}

/** The option for a choice that is not on offer. A contributed font that is gone is marked missing. */
function optionFor(choice: FontChoice, monospace: boolean, fonts: readonly ResolvedFont[]): FontOption {
  const family = fontFamilyFor(choice, monospace, fonts)
  switch (choice.kind) {
    case 'contributed':
      return {
        key: `contributed:${choice.id}`,
        label: `${choice.id} (missing)`,
        group: 'Missing',
        choice,
        family
      }
    case 'installed':
      return { key: `installed:${choice.family}`, label: choice.family, group: 'Installed', choice, family }
    default:
      return { key: 'system', label: 'System default', group: 'System', choice, family }
  }
}

/**
 * A sample of the shell's roles as the draft would show them. Inert: it is a picture of text, not text to use, so
 * the screen reader hears one description of it.
 */
function FontsPreview({ roles }: { roles: Record<string, RoleStyle> }) {
  const sample = (role: string) => roles[role]
  return (
    <Box
      role="img"
      aria-label="A sample of the roles in the chosen fonts"
      {...{ inert: '' }}
      sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 2, display: 'grid', gap: 1 }}
    >
      <Box sx={sample('title')}>Household accounts</Box>
      <Box sx={sample('heading')}>Chequing</Box>
      <Box sx={sample('body')}>The balance at the end of the month, with the cheques that have not cleared yet.</Box>
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'baseline' }}>
        <Box sx={sample('caption')}>Last reconciled 30 November</Box>
        <Box sx={sample('small')}>3 pending</Box>
        <Box sx={sample('menu')}>File · Edit · View</Box>
      </Box>
      <Box component="table" sx={{ borderCollapse: 'collapse', '& td, & th': { py: 0.25, pr: 3, textAlign: 'left' } }}>
        <thead>
          <tr>
            {['Date', 'Payee', 'Amount'].map(label => (
              <Box component="th" key={label} sx={sample('label')}>
                {label}
              </Box>
            ))}
          </tr>
        </thead>
        <tbody>
          {[
            ['2026-12-01', 'Grocer', '−84.17'],
            ['2026-12-03', 'Pay', '2,310.00']
          ].map(([date, payee, amount]) => (
            <tr key={date}>
              <Box component="td" sx={sample('register')}>
                {date}
              </Box>
              <Box component="td" sx={sample('register')}>
                {payee}
              </Box>
              <Box component="td" sx={{ ...sample('figures'), textAlign: 'right' }}>
                {amount}
              </Box>
            </tr>
          ))}
        </tbody>
      </Box>
      <Box sx={sample('code')}>ledger.balance(2026-12-31) = 4,118.62</Box>
    </Box>
  )
}
