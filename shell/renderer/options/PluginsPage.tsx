import { useCallback, useEffect, useState } from 'react'
import type { OptionsPageProps } from '@tessera/types'
import { Alert, Box, Button, List, ListItemButton, ListItemText, Paper, Stack, Typography } from '@tessera/ui'
import { createRendererLogger } from '@tessera/types'
import type { ManagedPlugin } from '../../../shared/plugins/management'
import { PLUGINS_CHANGED, PLUGINS_LIST } from '../../../shared/plugins/management'
import { Loading } from '../Loading'

const log = createRendererLogger('renderer.plugins')

export function PluginsPage({ value, onChange, disabled }: OptionsPageProps<string[]>) {
  const [plugins, setPlugins] = useState<ManagedPlugin[]>()
  const [failure, setFailure] = useState<string>()
  const [selectedAvailable, setSelectedAvailable] = useState<string>()
  const [selectedActive, setSelectedActive] = useState<string>()

  const refresh = useCallback(async () => {
    try {
      setPlugins(await window.api.invoke<ManagedPlugin[]>(PLUGINS_LIST))
      setFailure(undefined)
    } catch (err) {
      log.error('[plugins] Could not list plugins', err)
      setFailure(err instanceof Error ? err.message : String(err))
    }
  }, [])

  useEffect(() => {
    void refresh()
    return window.api.on(PLUGINS_CHANGED, () => {
      void refresh()
    })
  }, [refresh])

  if (!plugins) {
    return failure ? (
      <Alert severity="error">Plugins could not be loaded: {failure}</Alert>
    ) : (
      <Loading>Loading…</Loading>
    )
  }

  const enabled = new Set(value)
  const available = plugins.filter(plugin => !enabled.has(plugin.id))
  const active = plugins.filter(plugin => enabled.has(plugin.id))

  return (
    <Stack spacing={2}>
      <Typography color="text.secondary">
        Plugin changes take effect when you click Apply or OK. Cancel discards your pending changes.
      </Typography>
      {failure && <Alert severity="warning">Plugin status could not be refreshed: {failure}</Alert>}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)', gap: 1.5 }}>
        <PluginList
          title="Available plugins"
          activeList={false}
          plugins={available}
          selected={selectedAvailable}
          disabled={disabled}
          onSelect={id => {
            setSelectedAvailable(id)
            setSelectedActive(undefined)
          }}
        />
        <Stack spacing={1} sx={{ justifyContent: 'center' }}>
          <Button
            variant="outlined"
            disabled={
              disabled ||
              selectedAvailable === undefined ||
              (available.find(plugin => plugin.id === selectedAvailable)?.serviceConflicts?.length ?? 0) > 0
            }
            onClick={() => {
              if (!selectedAvailable) return
              onChange([...value, selectedAvailable])
              setSelectedAvailable(undefined)
            }}
          >
            Enable
          </Button>
          <Button
            variant="outlined"
            disabled={
              disabled ||
              selectedActive === undefined ||
              active.find(plugin => plugin.id === selectedActive)?.nonDisableable === true ||
              (active.find(plugin => plugin.id === selectedActive)?.serviceLocks?.length ?? 0) > 0
            }
            onClick={() => {
              if (!selectedActive) return
              onChange(value.filter(pluginId => pluginId !== selectedActive))
              setSelectedActive(undefined)
            }}
          >
            Disable
          </Button>
        </Stack>
        <PluginList
          title="Active plugins"
          activeList
          plugins={active}
          selected={selectedActive}
          disabled={disabled}
          onSelect={id => {
            setSelectedActive(id)
            setSelectedAvailable(undefined)
          }}
        />
      </Box>
      {plugins.some(plugin => enabled.has(plugin.id) && plugin.enabled && !plugin.active) && (
        <Alert severity="info">
          Some enabled plugins are not running because activation failed or a required service is unavailable.
        </Alert>
      )}
    </Stack>
  )
}

function PluginList({
  title,
  activeList,
  plugins,
  selected,
  disabled,
  onSelect
}: {
  title: string
  activeList: boolean
  plugins: ManagedPlugin[]
  selected?: string
  disabled: boolean
  onSelect(id: string): void
}) {
  return (
    <Paper variant="outlined" sx={{ minWidth: 0 }}>
      <Typography variant="subtitle2" sx={{ px: 1.5, pt: 1.5 }}>
        {title} ({plugins.length})
      </Typography>
      <List aria-label={title} dense sx={{ maxHeight: 300, overflowY: 'auto' }}>
        {plugins.map(plugin => (
          <ListItemButton
            key={plugin.id}
            selected={selected === plugin.id}
            disabled={
              disabled ||
              (activeList
                ? plugin.nonDisableable || (plugin.serviceLocks?.length ?? 0) > 0
                : (plugin.serviceConflicts?.length ?? 0) > 0)
            }
            onClick={() => onSelect(plugin.id)}
          >
            <ListItemText
              primary={plugin.name}
              secondary={[
                plugin.version,
                plugin.origin === 'bundled' ? 'Bundled' : plugin.origin === 'user' ? 'User-installed' : undefined,
                plugin.active ? 'Running' : 'Not running',
                plugin.nonDisableable ? 'Built in · cannot be disabled' : undefined,
                ...(plugin.serviceConflicts ?? []).map(
                  conflict => `Blocked: ${conflict.providerName} provides ${conflict.serviceId}`
                ),
                ...(plugin.serviceLocks ?? []).map(serviceId => `Provider locked in Options: ${serviceId}`)
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          </ListItemButton>
        ))}
        {plugins.length === 0 && (
          <Typography color="text.secondary" sx={{ px: 1.5, py: 2 }}>
            None
          </Typography>
        )}
      </List>
    </Paper>
  )
}
