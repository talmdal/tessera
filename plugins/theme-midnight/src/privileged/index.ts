import type { PluginContext } from '@tessera/types'

export function activate(context: PluginContext) {
  const id = `${context.pluginId}.midnight`
  context.subscriptions.push(
    context.extensions.contribute(context.pluginId, 'shell.themes', id, {
      id,
      label: 'Midnight',
      dark: { primary: '#a5b4fc', secondary: '#f0abfc', background: { default: '#05060f', paper: '#0d1020' } }
    })
  )
}
