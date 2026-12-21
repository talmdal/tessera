// core/plugins/PluginManager.ts
import { PluginManifest, parseManifest, providedServices, requiredServices } from '../../shared/plugins/manifest'
import type { ManagedPlugin } from '../../shared/plugins/management'
import { PluginDescriptor, PluginOrigin, PluginSource } from '../ports'
import { planActivation } from './activationPlan'
import { createPluginContext } from './PluginContext'
import { Logger, PluginScope, PluginRuntime } from '@tessera/types'
import { PrivilegedPluginModule } from './types'

interface ActivePlugin {
  manifest: PluginManifest
  location: string
  origin?: PluginOrigin
  module: PrivilegedPluginModule
  scope: PluginScope
}

interface DiscoveredPlugin {
  descriptor: PluginDescriptor
  manifest: PluginManifest
}

/** Which plugins the user's bootstrap configuration (read before activation) lets through, and in what order. */
export interface PluginSelection {
  /** Explicit opt-outs for plugins enabled by default. */
  disabled?: readonly string[]
  /** Explicitly enabled ids whose manifests default them off. */
  enabled?: readonly string[]
  /** Ids activated first, in this order; the first provider of a contested service wins. */
  preferred?: readonly string[]
  /**
   * The application's own defaults: ranked after `preferred` and before everything else, so the user's choices
   * always win. Unlike `preferred`, an id that isn't installed is not worth a warning: it is not the user's setting.
   */
  defaultPreferred?: readonly string[]
}

const describe = (err: unknown) => (err instanceof Error ? err.message : String(err))

export class PluginManager {
  private readonly active = new Map<string, ActivePlugin>()

  constructor(
    private readonly source: PluginSource,
    private readonly runtime: PluginRuntime,
    private readonly log: Logger,
    private selection: PluginSelection = {}
  ) {}

  get activePlugins(): PluginManifest[] {
    return [...this.active.values()].map(p => p.manifest)
  }

  private readonly discovered = new Map<string, DiscoveredPlugin>()

  get managedPlugins(): ManagedPlugin[] {
    const discovered = [...this.discovered.values()]
    return discovered.map(({ descriptor, manifest }) => {
      const nonDisableable = this.isNonDisableable(descriptor, manifest)
      const provides = providedServices(manifest)
      const serviceConflicts = provides.flatMap(serviceId => {
        const providerId = this.runtime.services.providerOf(serviceId)
        if (providerId === undefined || providerId === manifest.id) return []
        const providerName = this.discovered.get(providerId)?.manifest.name ?? providerId
        return [{ serviceId, providerId, providerName }]
      })
      const serviceLocks =
        this.active.has(manifest.id) &&
        provides.some(serviceId =>
          discovered.some(
            candidate =>
              candidate.manifest.id !== manifest.id && providedServices(candidate.manifest).includes(serviceId)
          )
        )
          ? provides.filter(serviceId => this.runtime.services.providerOf(serviceId) === manifest.id)
          : []
      return {
        id: manifest.id,
        name: manifest.name,
        version: manifest.version,
        ...(descriptor.origin !== undefined && { origin: descriptor.origin }),
        enabledByDefault: manifest.enabledByDefault !== false,
        enabled: nonDisableable || (serviceConflicts.length === 0 && this.isEnabled(manifest)),
        active: this.active.has(manifest.id),
        nonDisableable,
        ...(serviceConflicts.length > 0 && { serviceConflicts }),
        ...(serviceLocks.length > 0 && { serviceLocks })
      }
    })
  }

  get disabledPluginIds(): string[] {
    return [...(this.selection.disabled ?? [])]
  }

  get enabledPluginIds(): string[] {
    return [...(this.selection.enabled ?? [])]
  }

  /** Every plugin found, enabled or not: its manifest, where it is and where it came from. */
  get discoveredPlugins(): { manifest: PluginManifest; location: string; origin?: PluginOrigin }[] {
    return [...this.discovered.values()].map(({ descriptor, manifest }) => ({
      manifest,
      location: descriptor.location,
      ...(descriptor.origin !== undefined && { origin: descriptor.origin })
    }))
  }

  /** Manifest, source location and origin of an active plugin. */
  get(id: string): { manifest: PluginManifest; location: string; origin?: PluginOrigin } | undefined {
    const plugin = this.active.get(id)
    return plugin && { manifest: plugin.manifest, location: plugin.location, origin: plugin.origin }
  }

  /**
   * Activates every discovered plugin, providers of a service before the
   * plugins that require it. A plugin that fails validation, dependency
   * resolution, loading or activation is logged and skipped; anything it
   * registered is rolled back.
   */
  async activateAll(): Promise<PluginManifest[]> {
    const candidates: PluginDescriptor[] = []

    for (const descriptor of await this.source.discover()) {
      let manifest: PluginManifest
      try {
        manifest = parseManifest(descriptor.manifest)
      } catch (err) {
        this.log.warn(`[plugins] Skipping ${descriptor.location}: ${describe(err)}`)
        continue
      }

      const active = this.active.get(manifest.id)
      if (active?.location === descriptor.location) {
        this.discovered.set(manifest.id, { descriptor, manifest })
        continue
      }
      const existing = candidates.find(c => c.manifest.id === manifest.id)?.location ?? active?.location
      if (existing) {
        this.log.warn(
          `[plugins] Skipping ${descriptor.location}: plugin "${manifest.id}" is already provided by ${existing}`
        )
        continue
      }
      this.discovered.set(manifest.id, { descriptor, manifest })
      candidates.push(descriptor)
    }

    const selected = this.select(candidates)
    const { order, skipped } = planActivation(selected, id => this.runtime.services.has(id))
    for (const { candidate, reason, level } of skipped) {
      const message = `[plugins] Skipping "${candidate.manifest.id}": ${reason}`
      if (level === 'info') this.log.info(message)
      else this.log.warn(message)
    }

    for (const descriptor of order) {
      // A provider that failed to activate leaves its dependents without the service.
      const manifest = descriptor.manifest
      const missing = requiredServices(manifest).find(service => !this.runtime.services.has(service))
      if (missing) {
        this.log.warn(`[plugins] Skipping "${manifest.id}": required service "${missing}" is not available`)
        continue
      }

      try {
        await this.activate(descriptor)
        this.log.info(`[plugins] Activated "${manifest.id}" ${manifest.version}`)
      } catch (err) {
        this.log.error(`[plugins] Failed to activate "${manifest.id}"`, err)
        continue
      }

      for (const service of providedServices(manifest)) {
        if (this.runtime.services.providerOf(service) !== manifest.id) {
          this.log.warn(`[plugins] "${manifest.id}" declares service "${service}" but did not provide it`)
        }
      }
    }

    return this.activePlugins
  }

  /** The active plugins that will be stopped, consumers before the requested provider. */
  deactivationPlan(id: string): string[] {
    return this.deactivationPlanFor([id])
  }

  /** The active plugins that will be stopped for a set of requested disables, consumers before providers. */
  deactivationPlanFor(ids: readonly string[]): string[] {
    const plan: string[] = []
    const visiting = new Set<string>()
    const planned = new Set<string>()

    const visit = (pluginId: string) => {
      const plugin = this.active.get(pluginId)
      if (!plugin || planned.has(pluginId) || visiting.has(pluginId)) return
      visiting.add(pluginId)
      const provided = new Set(providedServices(plugin.manifest))
      for (const other of [...this.active.values()].reverse()) {
        if (other !== plugin && requiredServices(other.manifest).some(service => provided.has(service))) {
          visit(other.manifest.id)
        }
      }
      visiting.delete(pluginId)
      planned.add(pluginId)
      plan.push(pluginId)
    }

    for (const id of ids) visit(id)
    return plan
  }

  /** Changes the user's enabled selection and applies the change to the running plugins. */
  async setEnabled(id: string, enabled: boolean): Promise<ManagedPlugin[]> {
    const discovered = this.discovered.get(id)
    if (!discovered) throw new Error(`Plugin "${id}" is not installed`)
    if (!enabled && this.isNonDisableable(discovered.descriptor, discovered.manifest)) {
      throw new Error(`Plugin "${id}" is bundled and cannot be disabled`)
    }

    const enabledIds = new Set(
      [...this.discovered.values()]
        .filter(({ descriptor, manifest }) => this.isNonDisableable(descriptor, manifest) || this.isEnabled(manifest))
        .map(({ manifest }) => manifest.id)
    )
    if (enabled) enabledIds.add(id)
    else enabledIds.delete(id)
    return this.setEnabledSelection([...enabledIds])
  }

  /** Applies a complete selection in one lifecycle pass. Unknown saved ids are preserved for later installs. */
  async setEnabledSelection(enabledIds: readonly string[]): Promise<ManagedPlugin[]> {
    const enabled = new Set(enabledIds)
    for (const id of enabled) {
      if (!this.discovered.has(id)) throw new Error(`Plugin "${id}" is not installed`)
    }
    for (const { descriptor, manifest } of this.discovered.values()) {
      if (this.isNonDisableable(descriptor, manifest)) enabled.add(manifest.id)
    }
    const disabled = new Set(this.selection.disabled ?? [])
    const explicitlyEnabled = new Set(this.selection.enabled ?? [])
    const known = new Set(this.discovered.keys())
    for (const id of known) {
      disabled.delete(id)
      explicitlyEnabled.delete(id)
    }
    for (const { descriptor, manifest } of this.discovered.values()) {
      if (this.isNonDisableable(descriptor, manifest)) continue
      if (enabled.has(manifest.id)) {
        if (manifest.enabledByDefault === false) explicitlyEnabled.add(manifest.id)
      } else if (manifest.enabledByDefault !== false) disabled.add(manifest.id)
    }
    this.selection = { ...this.selection, disabled: [...disabled], enabled: [...explicitlyEnabled] }

    const nowDisabled = [...this.active.keys()].filter(id => !enabled.has(id))
    await this.deactivateMany(nowDisabled)
    await this.activateAll()
    return this.managedPlugins
  }

  /** Prevents the generic plugin manager from switching an active provider of a contested service. */
  validateEnabledSelection(enabledIds: readonly string[]): void {
    const enabled = new Set(enabledIds)
    for (const plugin of this.managedPlugins) {
      if (plugin.serviceLocks?.length && !enabled.has(plugin.id)) {
        throw new Error(`Cannot change the active provider of service "${plugin.serviceLocks[0]}" from Plugin Options`)
      }
      if (!plugin.enabled && enabled.has(plugin.id) && plugin.serviceConflicts?.length) {
        const conflict = plugin.serviceConflicts[0]
        throw new Error(
          `Cannot enable "${plugin.name}" while "${conflict.providerName}" provides service "${conflict.serviceId}"`
        )
      }
    }
  }

  /**
   * Drops disabled plugins, then moves preferred ones to the front: the user's `preferred` first,
   * then the application's `defaultPreferred`.
   */
  private select(candidates: PluginDescriptor[]): PluginDescriptor[] {
    const { preferred = [], defaultPreferred = [] } = this.selection
    const known = new Set([...this.discovered.keys(), ...candidates.map(c => c.manifest.id)])
    for (const id of [...(this.selection.disabled ?? []), ...(this.selection.enabled ?? []), ...preferred]) {
      if (!known.has(id)) this.log.warn(`[plugins] The bootstrap configuration names "${id}", which is not installed`)
    }

    const enabled = candidates.filter(c => {
      const manifest = c.manifest as PluginManifest
      const explicitlyDisabled = (this.selection.disabled ?? []).includes(manifest.id)
      const isDisabled = !this.isNonDisableable(c, manifest) && !this.isEnabled(manifest)
      if (explicitlyDisabled && this.isNonDisableable(c, manifest)) {
        this.log.info(`[plugins] "${manifest.id}" is bundled and cannot be disabled`)
      }
      if (isDisabled) {
        const reason = explicitlyDisabled ? 'disabled by the bootstrap configuration' : 'disabled by default'
        this.log.info(`[plugins] "${c.manifest.id}" is ${reason}`)
      }
      return !isDisabled
    })
    const ranking = [...preferred, ...defaultPreferred.filter(id => !preferred.includes(id))]
    const rank = (c: PluginDescriptor) => {
      const i = ranking.indexOf(c.manifest.id)
      return i === -1 ? Infinity : i
    }
    // Array.prototype.sort is stable, so plugins of equal rank keep their discovery order.
    return [...enabled].sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) < rank(b) ? -1 : 1))
  }

  /** Deactivates a plugin, first deactivating any active plugin that requires a service it provides. */
  async deactivate(id: string) {
    await this.deactivateMany([id])
  }

  private async deactivateMany(ids: readonly string[]) {
    for (const pluginId of this.deactivationPlanFor(ids)) {
      const plugin = this.active.get(pluginId)
      if (!plugin) continue

      this.active.delete(pluginId)
      try {
        await plugin.module.deactivate?.()
      } catch (err) {
        this.log.error(`[plugins] Failed to deactivate "${pluginId}"`, err)
      } finally {
        plugin.scope.dispose()
      }
    }
  }

  async deactivateAll() {
    for (const id of [...this.active.keys()].reverse()) await this.deactivate(id)
  }

  private async activate(descriptor: PluginDescriptor) {
    const manifest = descriptor.manifest
    const module = toPrivilegedModule(await this.source.load(descriptor, manifest.privileged.entry))
    const scope = createPluginContext(manifest.id, this.runtime, { provides: providedServices(manifest) })

    try {
      await module.activate(scope.context)
    } catch (err) {
      scope.dispose()
      throw err
    }

    this.active.set(manifest.id, { manifest, location: descriptor.location, origin: descriptor.origin, module, scope })
  }

  private isNonDisableable(descriptor: PluginDescriptor, manifest: PluginManifest): boolean {
    return descriptor.origin === 'bundled' && manifest.nonDisableable === true
  }

  private isEnabled(manifest: PluginManifest): boolean {
    const id = manifest.id
    if ((this.selection.enabled ?? []).includes(id)) return true
    if ((this.selection.disabled ?? []).includes(id)) return false
    return manifest.enabledByDefault !== false
  }
}

/** Accepts both `export function activate` and a default-exported module object. */
function toPrivilegedModule(loaded: unknown): PrivilegedPluginModule {
  const candidates = [loaded, (loaded as { default?: unknown } | null)?.default]
  const module = candidates.find(
    c => typeof c === 'object' && c !== null && typeof (c as PrivilegedPluginModule).activate === 'function'
  )

  if (!module) throw new Error('Privileged entry does not export an activate function')
  return module as PrivilegedPluginModule
}
