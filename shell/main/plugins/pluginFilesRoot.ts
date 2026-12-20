// shell/main/plugins/pluginFilesRoot.ts
import fs from 'node:fs'
import path from 'node:path'

/**
 * The folder the plugin protocol serves for a plugin, or undefined when it has none. A plugin with renderer code
 * serves the folder of its remote entry. One without (a fonts plugin, say) serves a static `renderer/` folder,
 * which the plugin build copies as it is. Nothing else in a plugin's folder is reachable from a window.
 */
export function pluginFilesRoot(
  location: string,
  manifest: { renderer?: { entry: string } },
  isDirectory: (dir: string) => boolean = dir => fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory() === true
): string | undefined {
  if (manifest.renderer) return path.dirname(path.resolve(location, manifest.renderer.entry))
  const fallback = path.resolve(location, 'renderer')
  return isDirectory(fallback) ? fallback : undefined
}
