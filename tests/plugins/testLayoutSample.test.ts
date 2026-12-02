// The bundled test-layout plugin is the reference for layout contributions. Its icon goes through the same
// validator the shell uses, so a mistake in the sample shows up here.
import { describe, expect, it } from 'vitest'
import { createPluginContext, createPluginRuntime } from '../../core/plugins/PluginContext'
import { resolveIcons } from '../../shared/layout/resolveIcons'
import { ICONS_EXTENSION_POINT } from '../../shared/layout/types'
import { activate } from '../../plugins/test-layout/src/privileged/index'
import { createLogger } from '../helpers/runtime'

function activated() {
  const log = createLogger()
  const runtime = createPluginRuntime(undefined, log)
  activate(createPluginContext('test-layout', runtime).context)
  return { runtime, log }
}

describe('the test-layout sample: icons', () => {
  it("registers an icon that passes the shell's validation", () => {
    const { runtime } = activated()

    const { icons, diagnostics } = resolveIcons(
      runtime.extensions.getContributions(ICONS_EXTENSION_POINT),
      (pluginId, relative) => `tessera-plugin://${pluginId}/${relative}`
    )

    expect(diagnostics).toEqual([])
    expect(icons).toEqual([
      { id: 'test-layout.ping', url: 'tessera-plugin://test-layout/icons/ping.svg', pluginId: 'test-layout' }
    ])
  })
})

describe('the test-layout sample: bar items', () => {
  it('shows its ping count from the context key the plugin actually publishes', () => {
    const { runtime } = activated()
    const status = runtime.extensions
      .getContributions('shell.bar.items')
      .map(c => c.impl as { text?: string })
      .find(i => i.text?.startsWith('Sample pings'))!

    const keys = [...status.text!.matchAll(/\{([^{}]+)\}/g)].map(m => m[1].trim())

    expect(keys).toEqual(['test-layout.pings'])
    // ... and that key is one the plugin sets (activation publishes it)
    expect(runtime.contextKeys.snapshot()).toHaveProperty(keys[0])
  })
})
