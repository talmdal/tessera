import { channelFor, type LogRecord, type LogLevel } from '@tessera/types'
import { SHELL_CONTRIBUTOR_ID } from '../plugins/manifest'

export type { LogRecord, LogLevel }

const shell = (event: string) => channelFor(SHELL_CONTRIBUTOR_ID, event)

export const LOG_WRITE = shell('logs.write')
export const LOG_LIST = shell('logs.list')
export const LOG_OPEN_FOLDER = shell('logs.openFolder')

export const LOGS_DIALOG = 'shell.logs'
export const LOGS_DIALOG_MODULE = './Logs'
export const LOGS_COMMANDS = { show: 'shell.logs.show' } as const

export function isLogRecord(value: unknown): value is LogRecord {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    (record.level === 'info' || record.level === 'warn' || record.level === 'error') &&
    typeof record.source === 'string' &&
    typeof record.message === 'string' &&
    (record.detail === undefined || typeof record.detail === 'string')
  )
}
