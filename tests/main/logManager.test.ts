import { readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  configureLogManager,
  flushLogManager,
  getLogger,
  readRecentLogLines
} from '../../shell/main/logging/LogManager'

let directory: string

beforeAll(() => {
  directory = path.join(os.tmpdir(), `tessera-logs-${process.pid}-${Date.now()}`)
  configureLogManager(directory)
})

afterAll(async () => {
  vi.restoreAllMocks()
  await rm(directory, { recursive: true, force: true })
})

describe('the application log manager', () => {
  it('writes named logger records to a monthly file and provides recent lines', async () => {
    const stdout = vi.spyOn(process.stdout, 'write')
    const stderr = vi.spyOn(process.stderr, 'write')
    const log = getLogger('test.module')
    log.info('started')
    log.error('failed', new Error('example failure'))
    await flushLogManager()

    const files = await readdir(directory)
    const month = new Date().toISOString().slice(0, 7)
    expect(files).toContain(`tessera-${month}.log`)

    const lines = await readRecentLogLines()
    expect(lines.join('\n')).toContain('INFO [test.module] started')
    expect(lines.join('\n')).toContain('ERROR [test.module] failed')
    expect(lines.join('\n')).toContain('Error: example failure')
    expect(stdout).not.toHaveBeenCalled()
    expect(stderr).not.toHaveBeenCalled()
  })
})
