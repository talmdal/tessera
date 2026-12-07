import type { PluginContext, ThemeDescriptor } from '@tessera/types'
import { THEMES_EXTENSION_POINT } from '../../../../shared/theme/types'

export const TESSERA_THEME: ThemeDescriptor = {
  id: 'theme-tessera.tessera',
  label: 'Tessera',
  light: {
    primary: '#1976d2',
    secondary: '#9c27b0',
    error: '#d32f2f',
    warning: '#ed6c02',
    info: '#0288d1',
    success: '#2e7d32',
    background: { default: '#fafafa', paper: '#ffffff' },
    text: { primary: 'rgba(0, 0, 0, 0.87)', secondary: 'rgba(0, 0, 0, 0.6)' },
    divider: 'rgba(0, 0, 0, 0.12)'
  },
  dark: {
    primary: '#90caf9',
    secondary: '#ce93d8',
    error: '#f44336',
    warning: '#ffa726',
    info: '#29b6f6',
    success: '#66bb6a',
    background: { default: '#121212', paper: '#1e1e1e' },
    text: { primary: 'rgba(255, 255, 255, 0.87)', secondary: 'rgba(255, 255, 255, 0.6)' },
    divider: 'rgba(255, 255, 255, 0.12)'
  }
}

export function activate(context: PluginContext) {
  context.subscriptions.push(
    context.extensions.contribute(context.pluginId, THEMES_EXTENSION_POINT, TESSERA_THEME.id, TESSERA_THEME)
  )
}
