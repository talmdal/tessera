// e2e/fixtures.ts — launches the built Tessera app with a fresh profile for each test.
import { _electron as electron, test as base, type ElectronApplication, type Page } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const root = path.resolve(__dirname, '..')

export const test = base.extend<{
  /** An options file to start with (`tessera-options.json`): `{ namespace: { version, values } }`. */
  options: Record<string, { version: number; values: unknown }> | undefined
  app: ElectronApplication
  window: Page
}>({
  options: [undefined, { option: true }],

  app: async ({ options }, use) => {
    const main = path.join(root, 'dist', 'app.js')
    if (!fs.existsSync(main)) throw new Error(`${main} is missing; run \`npm run build\` first`)

    // A throwaway profile: options, layouts, plugin selection and logs never touch the user's own
    const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'tessera-e2e-'))
    if (options) fs.writeFileSync(path.join(userData, 'tessera-options.json'), JSON.stringify(options))
    const app = await electron.launch({
      args: [main, `--user-data-dir=${userData}`],
      cwd: root,
      env: { ...process.env, TESSERA_BUILT_RENDERER: '1' } as Record<string, string>
    })
    try {
      await use(app)
    } finally {
      await app.close()
      fs.rmSync(userData, { recursive: true, force: true })
    }
  },

  window: async ({ app }, use) => {
    await use(await app.firstWindow())
  }
})

export { expect } from '@playwright/test'
