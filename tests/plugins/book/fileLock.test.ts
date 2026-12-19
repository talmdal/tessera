// @vitest-environment node
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { acquireBookFileLock } from '../../../plugins/book/src/privileged/fileLock'

describe('book file locks', () => {
  let directory: string | undefined

  afterEach(async () => {
    if (directory) await rm(directory, { recursive: true, force: true })
    directory = undefined
  })

  it('allows only one holder at a time and allows a new holder after release', async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), 'tessera-book-lock-'))
    const file = path.join(directory, 'Home.tessera')
    await writeFile(file, '')

    const release = await acquireBookFileLock(file)
    await expect(acquireBookFileLock(file)).rejects.toMatchObject({ code: 'ELOCKED' })

    await release()
    const releaseAgain = await acquireBookFileLock(file)
    await releaseAgain()
  })

  it('locks a not-yet-created book path', async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), 'tessera-book-lock-'))
    const file = path.join(directory, 'New.tessera')

    const release = await acquireBookFileLock(file)
    await expect(acquireBookFileLock(file)).rejects.toMatchObject({ code: 'ELOCKED' })
    await release()
  })
})
