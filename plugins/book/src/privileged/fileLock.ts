import { realpath } from 'node:fs/promises'
import path from 'node:path'
import { lock } from 'proper-lockfile'

/** Acquires an inter-process lock for a book path, including paths whose file has not been created yet. */
export async function acquireBookFileLock(file: string): Promise<() => Promise<void>> {
  let canonical: string
  try {
    canonical = await realpath(file)
  } catch (err) {
    if (!(err instanceof Error) || !('code' in err) || err.code !== 'ENOENT') throw err
    canonical = path.join(await realpath(path.dirname(file)), path.basename(file))
  }

  return lock(canonical, { realpath: false, stale: 60_000, update: 20_000 })
}
