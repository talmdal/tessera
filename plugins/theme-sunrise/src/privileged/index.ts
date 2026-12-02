import type { PluginContext } from '@tessera/types'

export function activate(context: PluginContext) {
  const id = `${context.pluginId}.sunrise`
  context.subscriptions.push(
    context.extensions.contribute(context.pluginId, 'shell.themes', id, {
      id,
      label: 'Sunrise',
      light: { primary: '#c2410c', secondary: '#a16207', background: { default: '#fff7ed', paper: '#ffffff' } },
      dark: { primary: '#fb923c', secondary: '#facc15', background: { default: '#1c1410', paper: '#271c15' } }
    })
  )
}
