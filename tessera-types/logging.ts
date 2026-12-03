import type { Logger } from './ports'
import type { TesseraBridge } from './ipc'

export type LogLevel = 'info' | 'warn' | 'error'

export interface LogRecord {
  level: LogLevel
  source: string
  message: string
  detail?: string
}

export type LogWriter = (record: LogRecord, error?: unknown) => void

function describeError(error: unknown): string {
  if (error instanceof Error) return error.stack ?? `${error.name}: ${error.message}`
  if (typeof error === 'string') return error
  try {
    return (
      JSON.stringify(error, (_key, value: unknown) =>
        value instanceof Error ? { name: value.name, message: value.message, stack: value.stack } : value
      ) ?? String(error)
    )
  } catch {
    return String(error)
  }
}

export function createLogger(source: string, write: LogWriter): Logger {
  return {
    info: message => write({ level: 'info', source, message }),
    warn: message => write({ level: 'warn', source, message }),
    error: (message, error) =>
      write(
        {
          level: 'error',
          source,
          message,
          ...(error !== undefined && { detail: describeError(error) })
        },
        error
      )
  }
}

export function createRendererLogger(source: string): Logger {
  return createLogger(source, (record, error) => {
    const bridge = (globalThis as { window?: { api?: Pick<TesseraBridge, 'log'> } }).window?.api
    if (typeof bridge?.log === 'function') {
      bridge.log(record)
      return
    }

    const write = console[record.level]
    if (error === undefined) write(record.message)
    else write(record.message, error)
  })
}
