import { channelFor } from '@tessera/types'

const shell = (event: string) => channelFor('shell', event)

export interface ManagedPlugin {
  id: string
  name: string
  version: string
  origin?: 'bundled' | 'user'
  enabledByDefault: boolean
  /** Whether this plugin is selected and not blocked by a currently active service provider. */
  enabled: boolean
  /** Whether this plugin's module is running now. */
  active: boolean
  nonDisableable: boolean
  /** Services currently provided by another plugin; candidates with conflicts cannot be enabled in Options. */
  serviceConflicts?: { serviceId: string; providerId: string; providerName: string }[]
  /** Services this active plugin provides while another discovered plugin can provide the same id. */
  serviceLocks?: string[]
}

export const PLUGINS_LIST = shell('plugins.list')
export const PLUGINS_DEACTIVATION_PLAN = shell('plugins.deactivation-plan')
export const PLUGINS_SET_ENABLED = shell('plugins.set-enabled')
export const PLUGINS_APPLY_SELECTION = shell('plugins.apply-selection')
export const PLUGINS_OPTIONS_NAMESPACE = 'shell.plugins'
export const PLUGINS_CHANGED_EVENT = 'plugins.changed'
export const PLUGINS_CHANGED = shell(PLUGINS_CHANGED_EVENT)

export interface PluginIdRequest {
  id: string
}

export interface SetPluginEnabledRequest {
  id: string
  enabled: boolean
  expectedDeactivations?: string[]
}

export type SetPluginEnabledResponse =
  { status: 'confirmation-required'; deactivations: string[] } | { status: 'updated'; plugins: ManagedPlugin[] }

export interface ApplyPluginSelectionRequest {
  enabled: string[]
  expectedDeactivations?: string[]
}

export type ApplyPluginSelectionResponse =
  { status: 'confirmation-required'; deactivations: string[] } | { status: 'updated'; plugins: ManagedPlugin[] }
