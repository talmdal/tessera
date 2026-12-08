import type { IpcMessage, Logger, PluginContext } from '@tessera/types'
import type { PluginManager } from '../../../core/plugins/PluginManager'
import type {
  ApplyPluginSelectionRequest,
  ApplyPluginSelectionResponse,
  PluginIdRequest,
  SetPluginEnabledRequest,
  SetPluginEnabledResponse
} from '../../../shared/plugins/management'
import {
  PLUGINS_DEACTIVATION_PLAN,
  PLUGINS_APPLY_SELECTION,
  PLUGINS_CHANGED_EVENT,
  PLUGINS_LIST,
  PLUGINS_SET_ENABLED
} from '../../../shared/plugins/management'

export function registerPluginManagement(
  shell: PluginContext,
  plugins: PluginManager,
  persistPluginSelection: (disabledIds: string[], enabledIds: string[]) => void,
  log: Logger
): void {
  const requireWindow = (msg: IpcMessage) => {
    if (msg.sender?.windowId === undefined || msg.sender.windowId < 0) {
      throw new Error('Plugin management is available only to a window')
    }
  }

  shell.ipc.register(PLUGINS_LIST, msg => {
    requireWindow(msg)
    return plugins.managedPlugins
  })

  shell.ipc.register(PLUGINS_DEACTIVATION_PLAN, (msg: IpcMessage<PluginIdRequest>) => {
    requireWindow(msg)
    const id = msg.data?.id
    if (typeof id !== 'string') throw new Error('Which plugin?')
    if (!plugins.managedPlugins.some(plugin => plugin.id === id)) throw new Error(`Plugin "${id}" is not installed`)
    return plugins.deactivationPlan(id)
  })

  shell.ipc.register(PLUGINS_SET_ENABLED, async (msg: IpcMessage<SetPluginEnabledRequest>) => {
    requireWindow(msg)
    const { id, enabled, expectedDeactivations } = msg.data ?? {}
    if (typeof id !== 'string' || typeof enabled !== 'boolean') throw new Error('Malformed plugin selection')
    const plugin = plugins.managedPlugins.find(candidate => candidate.id === id)
    if (!plugin) throw new Error(`Plugin "${id}" is not installed`)
    if (!enabled && plugin.nonDisableable) throw new Error(`Plugin "${id}" is bundled and cannot be disabled`)
    const enabledIds = new Set(
      plugins.managedPlugins.filter(candidate => candidate.enabled).map(candidate => candidate.id)
    )
    if (enabled) enabledIds.add(id)
    else enabledIds.delete(id)
    plugins.validateEnabledSelection([...enabledIds])

    if (!enabled) {
      const currentPlan = plugins.deactivationPlan(id)
      if (
        !Array.isArray(expectedDeactivations) ||
        expectedDeactivations.length !== currentPlan.length ||
        expectedDeactivations.some((pluginId, index) => pluginId !== currentPlan[index])
      ) {
        return { status: 'confirmation-required', deactivations: currentPlan } satisfies SetPluginEnabledResponse
      }
    }

    const disabled = new Set(plugins.disabledPluginIds)
    const explicitlyEnabled = new Set(plugins.enabledPluginIds)
    if (enabled) {
      disabled.delete(id)
      if (!plugin.enabledByDefault) explicitlyEnabled.add(id)
      else explicitlyEnabled.delete(id)
    } else {
      explicitlyEnabled.delete(id)
      if (!plugin.enabledByDefault) disabled.delete(id)
      else disabled.add(id)
    }
    for (const candidate of plugins.managedPlugins) {
      if (candidate.nonDisableable) {
        disabled.delete(candidate.id)
        explicitlyEnabled.delete(candidate.id)
      }
    }
    persistPluginSelection([...disabled], [...explicitlyEnabled])

    const updated = await plugins.setEnabled(id, enabled)
    shell.events.emit(PLUGINS_CHANGED_EVENT)
    const failed = updated.find(candidate => candidate.id === id && candidate.enabled && !candidate.active)
    if (enabled && failed) {
      log.warn(`[plugins] "${id}" is enabled but did not activate; see the log for its startup problem`)
    }
    return { status: 'updated', plugins: updated } satisfies SetPluginEnabledResponse
  })

  shell.ipc.register(PLUGINS_APPLY_SELECTION, async (msg: IpcMessage<ApplyPluginSelectionRequest>) => {
    requireWindow(msg)
    const { enabled: requestedEnabled, expectedDeactivations } = msg.data ?? {}
    if (
      !Array.isArray(requestedEnabled) ||
      requestedEnabled.some(id => typeof id !== 'string') ||
      new Set(requestedEnabled).size !== requestedEnabled.length
    ) {
      throw new Error('Malformed plugin selection')
    }

    const current = plugins.managedPlugins
    const known = new Set(current.map(plugin => plugin.id))
    for (const id of requestedEnabled) {
      if (!known.has(id)) throw new Error(`Plugin "${id}" is not installed`)
    }

    const enabled = new Set(requestedEnabled)
    for (const plugin of current) {
      if (plugin.nonDisableable) enabled.add(plugin.id)
    }
    plugins.validateEnabledSelection([...enabled])
    const turningOff = current
      .filter(plugin => plugin.enabled && !plugin.nonDisableable && !enabled.has(plugin.id))
      .map(plugin => plugin.id)
    const deactivations = plugins.deactivationPlanFor(turningOff)
    const changedPlan =
      expectedDeactivations !== undefined &&
      (!Array.isArray(expectedDeactivations) ||
        expectedDeactivations.length !== deactivations.length ||
        expectedDeactivations.some((id, index) => id !== deactivations[index]))
    const hasDependents = deactivations.some(id => !turningOff.includes(id))
    if (changedPlan || (hasDependents && expectedDeactivations === undefined)) {
      return { status: 'confirmation-required', deactivations } satisfies ApplyPluginSelectionResponse
    }

    const disabled = new Set(plugins.disabledPluginIds.filter(id => !known.has(id)))
    const explicitlyEnabled = new Set(plugins.enabledPluginIds.filter(id => !known.has(id)))
    for (const plugin of current) {
      if (plugin.nonDisableable) continue
      if (enabled.has(plugin.id)) {
        if (!plugin.enabledByDefault) explicitlyEnabled.add(plugin.id)
      } else if (plugin.enabledByDefault) {
        disabled.add(plugin.id)
      }
    }

    persistPluginSelection([...disabled], [...explicitlyEnabled])
    const updated = await plugins.setEnabledSelection([...enabled])
    shell.events.emit(PLUGINS_CHANGED_EVENT)
    return { status: 'updated', plugins: updated } satisfies ApplyPluginSelectionResponse
  })
}
