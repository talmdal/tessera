// `npm run seed:book` — builds the “Household” test book and the bank files that go with it.
//
// The work is in scripts/seed/, which imports the plugins' own source through the `@tessera/*` aliases. Those
// aliases are a bundler's, not Node's, so this launcher bundles the source and its runtime dependencies before
// running it from a temporary directory.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import esbuild from 'esbuild'

const API_PACKAGES = ['book-api', 'accounts-api', 'recurring-api', 'exchange-api']

const aliases = (): Record<string, string> => ({
  '@tessera/types': path.resolve(process.cwd(), 'tessera-types/index.ts'),
  '@tessera/storage-kit': path.resolve(process.cwd(), 'packages/storage-kit/index.ts'),
  ...Object.fromEntries(
    API_PACKAGES.map(name => [`@tessera/${name}`, path.resolve(process.cwd(), 'packages', name, 'index.ts')])
  )
})

const out = path.join(await fs.promises.mkdtemp(path.join(os.tmpdir(), 'tessera-seed-')), 'seed.mjs')

try {
  await esbuild.build({
    entryPoints: [path.resolve('scripts/seed/run.ts')],
    outfile: out,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    sourcemap: 'inline',
    // The lock library is CommonJS and calls require(); the temporary ESM bundle needs its own require.
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
    alias: aliases()
  })

  const { run } = (await import(pathToFileURL(out).href)) as { run(argv: string[]): Promise<void> }
  await run(process.argv.slice(2))
} catch (err) {
  console.error(err instanceof Error ? err.message : err)
  process.exitCode = 1
} finally {
  await fs.promises.rm(path.dirname(out), { recursive: true, force: true })
}
