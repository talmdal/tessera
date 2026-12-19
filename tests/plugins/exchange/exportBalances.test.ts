// @vitest-environment node
// The balances an export writes, through the real export service and writers: the CSV `Balance` column matches
// the register however the rows are filtered, a voided row counts for nothing, and a QIF file carries the
// account's opening balance so that reading it back arrives at the same figures.
import { describe, expect, it } from 'vitest'
import { KitStorageEngine, memoryDriver } from '@tessera/storage-kit'
import { SHELL_FILES_SERVICE, SHELL_PROMPTS_SERVICE } from '@tessera/types'
import { BOOK_COMMANDS } from '@tessera/book-api'
import { ACCOUNTS_SERVICE, type AccountsService } from '@tessera/accounts-api'
import { EXCHANGE_PLUGIN_ID, EXCHANGE_SERVICE, type ExchangeService, type ExportRequest } from '@tessera/exchange-api'
import { createPluginContext, createPluginRuntime } from '../../../core/plugins/PluginContext'
import { activate as activateAccounts } from '../../../plugins/accounts/src/privileged/index'
import { activate as activateBook } from '../../../plugins/book/src/privileged/index'
import { activate as activateExchange } from '../../../plugins/exchange/src/privileged/index'
import { CSV_FORMAT, activate as activateCsv } from '../../../plugins/exchange.csv/src/privileged/index'
import { QIF_FORMAT, activate as activateQif, readQif } from '../../../plugins/exchange.qif/src/privileged/index'
import {
  fakeFiles,
  fakePrompts,
  file,
  logger,
  memoryAppState,
  memoryBackupDisk,
  memoryBookFileLock,
  memoryDisk
} from '../book/harness'
import { chequing, fakeDisk } from './harness'

/**
 * Chequing, opening 1,000.00 on 2026-01-01, named past QIF's fifteen characters. Cleared rows in September,
 * October and November; in October a voided 400.00 and an uncleared 50.00; an uncleared December row.
 */
async function setup() {
  const log = logger()
  const runtime = createPluginRuntime(undefined, log)
  const driver = memoryDriver()
  const disk = memoryDisk(driver)
  const { files } = fakeFiles(driver, disk)
  runtime.services.provide('storage-memory', 'storage.engine', new KitStorageEngine(driver))
  runtime.services.provide('app-state', 'app.state', memoryAppState())
  runtime.services.provide('shell', SHELL_FILES_SERVICE, files)
  runtime.services.provide('shell', SHELL_PROMPTS_SERVICE, fakePrompts().prompts)
  await activateBook(createPluginContext('book', runtime).context, {
    disk: disk.disk,
    backupDisk: memoryBackupDisk().disk,
    acquireFileLock: memoryBookFileLock()
  })
  await activateAccounts(createPluginContext('accounts', runtime).context)
  const out = fakeDisk({})
  await activateExchange(createPluginContext(EXCHANGE_PLUGIN_ID, runtime).context, { disk: out.disk })
  await activateCsv(createPluginContext('exchange-csv', runtime).context)
  await activateQif(createPluginContext('exchange-qif', runtime).context)
  files.showSaveDialog.mockResolvedValueOnce(file('Home.tessera'))
  await runtime.commands.execute(BOOK_COMMANDS.new)
  const accounts = runtime.services.get<AccountsService>(ACCOUNTS_SERVICE)
  const exchange = runtime.services.get<ExchangeService>(EXCHANGE_SERVICE)

  const account = await accounts.createAccount(chequing({ name: 'Everyday Chequing', openingBalance: 100000 }))
  const t = accounts.transactions(account.id)
  const sep = await t.create({ date: '2026-09-10', amount: -10000, payee: 'Sep' })
  const oct = await t.create({ date: '2026-10-10', amount: -20000, payee: 'Oct' })
  const voided = await t.create({ date: '2026-10-15', amount: -40000, payee: 'Voided' })
  await t.create({ date: '2026-10-20', amount: -5000, payee: 'Uncleared' })
  const nov = await t.create({ date: '2026-11-10', amount: 30000, payee: 'Nov' })
  await t.create({ date: '2026-12-01', amount: -7000, payee: 'Dec' })
  await t.setStatus([sep.id, oct.id, nov.id], 'cleared', { confirm: [] })
  await t.setVoided([voided.id], true, { confirm: [] })

  const exported = async (request: Partial<ExportRequest> & Pick<ExportRequest, 'formatId'>) => {
    const path = `/out/${out.written.size}`
    await exchange.export({ scope: { kind: 'account', accountId: account.id }, path, ...request })
    return out.written.get(path)!
  }
  /** The register's running balance after each row, by payee. */
  const register = async () => new Map((await t.register()).rows.map(row => [row.payeeName!, row.balance] as const))
  return { account, exported, register }
}

/** Each CSV row as `{ column: cell }`, by payee. */
function csvRows(bytes: Uint8Array) {
  const [head, ...lines] = new TextDecoder().decode(bytes).replace(/^\uFEFF/, '').trim().split('\r\n')
  const columns = head.split(',')
  return new Map(
    lines.map(line => {
      const cells = Object.fromEntries(line.split(',').map((cell, at) => [columns[at], cell]))
      return [cells.Payee, cells] as const
    })
  )
}

const minor = (cell: string) => Math.round(Number(cell) * 100)

describe('the CSV Balance column', () => {
  const FILTERS: [string, Partial<ExportRequest>][] = [
    ['everything', {}],
    ['a date range with transactions after it', { range: { from: '2026-10-01', to: '2026-10-31' } }],
    ['voided rows included', { includeVoided: true }],
    ['cleared rows only', { clearedOnly: true }]
  ]
  for (const [label, filter] of FILTERS) {
    it(`is the register's running balance on every row: ${label}`, async () => {
      const env = await setup()
      const rows = csvRows(await env.exported({ formatId: CSV_FORMAT, ...filter }))
      const register = await env.register()
      expect(rows.size).toBeGreaterThan(0)
      for (const [payee, cells] of rows) expect(minor(cells.Balance), payee).toBe(register.get(payee))
    })
  }

  it('writes a voided row at nothing, marked Void, with the balance unchanged by it', async () => {
    const env = await setup()
    const rows = csvRows(await env.exported({ formatId: CSV_FORMAT, includeVoided: true }))
    expect(rows.get('Voided')).toMatchObject({ Amount: '0.00', Status: 'Void', Balance: rows.get('Oct')!.Balance })
  })
})

describe('a QIF round trip', () => {
  for (const flavour of ['microsoft', 'standard'] as const) {
    it(`carries the opening balance, so the figures read back are the book's (${flavour})`, async () => {
      const env = await setup()
      const bytes = await env.exported({ formatId: QIF_FORMAT, formatOptions: { flavour }, includeVoided: true })
      const [statement] = (await readQif(bytes, { formatId: QIF_FORMAT })).statements

      // The opening record became the statement's starting point, not a transaction
      expect(statement.transactions.map(row => row.payee)).toEqual(['Sep', 'Oct', 'Voided', 'Uncleared', 'Nov', 'Dec'])
      const sum = statement.transactions.reduce((n, row) => n + row.amount, 0)
      expect(statement.balances?.ledger?.amount).toBe(88000)
      expect(statement.balances!.ledger!.amount - sum).toBe(100000)
      // The voided row is read back as void, at nothing, without the mark in its payee
      expect(statement.transactions.find(row => row.payee === 'Voided')).toMatchObject({ amount: 0, voided: true })
    })
  }

  it('starts a date range from the balance before it', async () => {
    const env = await setup()
    const bytes = await env.exported({ formatId: QIF_FORMAT, range: { from: '2026-10-01', to: '2026-10-31' } })
    const text = new TextDecoder('windows-1252').decode(bytes)
    // 1,000.00 less September's 100.00, dated the first day of the range
    expect(text).toContain('D10/1/2026\r\nT900.00\r\nU900.00\r\nCX\r\nPOpening Balance\r\nL[Everyday Chequing]\r\n^')
    const [statement] = (await readQif(bytes, { formatId: QIF_FORMAT })).statements
    // October's cleared and uncleared rows: 900.00 - 200.00 - 50.00
    expect(statement.balances?.ledger?.amount).toBe(65000)
  })
})
