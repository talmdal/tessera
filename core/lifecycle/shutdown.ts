// core/lifecycle/shutdown.ts
import { AppLifecycle, ShutdownReason } from './AppLifecycle'

/**
 * The shutdown sequence: ShuttingDown listeners, then every plugin's
 * deactivation (dependents before providers), then ShutDown.
 * Resolves `false`, with nothing deactivated, if a listener vetoed. `confirmed` runs once no one has: the
 * shutdown will happen, so the shell can hide its windows before plugins (themes among them) go away.
 */
export async function shutdownApp(
  lifecycle: AppLifecycle,
  plugins: { deactivateAll(): Promise<void> },
  reason: ShutdownReason = 'user',
  confirmed?: () => void
): Promise<boolean> {
  if (!(await lifecycle.requestShutdown(reason))) return false

  confirmed?.()
  await plugins.deactivateAll()
  await lifecycle.markShutDown()
  return true
}
