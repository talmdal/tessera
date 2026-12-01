import { mkdirSync } from 'node:fs'
import { open, readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import DailyRotateFile from 'winston-daily-rotate-file'
import winston from 'winston'
import { createLogger as createLoggerFacade, type Logger } from '@tessera/types'
import type { LogRecord } from '../../../shared/logging/types'

export const LOG_MAX_LINES = 1_000
const MAX_TAIL_BYTES_PER_FILE = 512 * 1024
const MAX_TAIL_FILES = 12

let logger: winston.Logger | undefined
let logDirectory: string | undefined

const format = winston.format.combine(
  winston.format.timestamp(),
  winston.format.printf(({ timestamp, level, source, message, detail }) => {
    const lines = [`${timestamp} ${level.toUpperCase()} [${source ?? 'shell'}] ${message}`]
    if (typeof detail === 'string' && detail.length > 0) lines.push(detail)
    return lines.join('\n')
  })
)

export function configureLogManager(directory: string): void {
  if (logger !== undefined) {
    if (logDirectory !== directory) throw new Error('The log manager is already configured for another directory')
    return
  }

  mkdirSync(directory, { recursive: true })
  logDirectory = directory
  logger = winston.createLogger({
    level: 'info',
    format,
    transports: [
      new DailyRotateFile({
        dirname: directory,
        filename: 'tessera-%DATE%.log',
        datePattern: 'YYYY-MM',
        maxSize: '10m',
        maxFiles: '180d'
      })
    ]
  })
  logger.on('error', error => {
    process.stderr.write(`Logger transport error: ${error.stack ?? error.message}\n`)
  })
}

export function getLogger(source: string): Logger {
  return createLoggerFacade(source, record => writeLogRecord(record))
}

export function writeLogRecord(record: LogRecord): void {
  if (logger === undefined) throw new Error('The log manager has not been configured')
  logger.log({
    level: record.level,
    message: record.message,
    source: record.source,
    ...(record.detail !== undefined && { detail: record.detail })
  })
}

export function getLogDirectory(): string {
  if (logDirectory === undefined) throw new Error('The log manager has not been configured')
  return logDirectory
}

export async function flushLogManager(): Promise<void> {
  const active = logger
  if (active === undefined) return
  await new Promise<void>((resolve, reject) => {
    active.once('finish', resolve)
    active.once('error', reject)
    active.end()
  })
}

async function tailFile(filePath: string): Promise<string[]> {
  const handle = await open(filePath, 'r')
  try {
    const { size } = await handle.stat()
    const length = Math.min(size, MAX_TAIL_BYTES_PER_FILE)
    const buffer = Buffer.alloc(length)
    await handle.read(buffer, 0, length, size - length)
    const lines = buffer.toString('utf8').split(/\r?\n/)
    if (length < size) lines.shift()
    return lines.filter(Boolean)
  } finally {
    await handle.close()
  }
}

export async function readRecentLogLines(limit = LOG_MAX_LINES): Promise<string[]> {
  const directory = getLogDirectory()
  const candidates = await readdir(directory)
  const files = (
    await Promise.all(
      candidates
        .filter(name => /^tessera-.*\.log(?:\.\d+)?$/.test(name))
        .map(async name => ({ name, modified: (await stat(path.join(directory, name))).mtimeMs }))
    )
  )
    .sort((a, b) => b.modified - a.modified)
    .slice(0, MAX_TAIL_FILES)

  const newestFirst: string[] = []
  for (const file of files) {
    const lines = await tailFile(path.join(directory, file.name))
    for (let index = lines.length - 1; index >= 0; index--) {
      newestFirst.push(lines[index])
      if (newestFirst.length >= limit) return newestFirst.reverse()
    }
  }
  return newestFirst.reverse()
}
