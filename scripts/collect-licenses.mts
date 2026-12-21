// scripts/collect-licenses.mts — writes dist/licenses: the shell's licence declarations and their texts, for the
// Help ▸ Licences list. Fails the build if a shipped package's licence can't be told or has no text.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { collectShellLicenses, writeShellLicenses } from './licenses/collect.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const collected = collectShellLicenses(root)
if (collected.problems.length > 0) {
  console.error(`[licenses] ${collected.problems.join('\n[licenses] ')}`)
  process.exit(1)
}
writeShellLicenses(collected, path.join(root, 'dist', 'licenses'))
console.log(
  `[licenses] ${collected.declarations.notices?.length ?? 0} packages under ${collected.declarations.licenses?.length ?? 0} licences`
)
