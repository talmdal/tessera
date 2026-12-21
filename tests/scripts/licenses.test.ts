// @vitest-environment node
// The shell's licence declarations, collected at build time from the packages the app ships.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { collectShellLicenses, writeShellLicenses } from '../../scripts/licenses/collect'

let root: string
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'tessera-collect-'))
})
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true })
})

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  fs.writeFileSync(path.join(root, file), text)
}

function project(packages: Record<string, object>) {
  write('package.json', JSON.stringify({ name: 'tessera', version: '0.1.0', license: 'MIT' }))
  write('LICENSE', 'MIT License\n\nCopyright (c) 2026 Tim Almdal\n\nPermission is hereby granted.')
  write('package-lock.json', JSON.stringify({ packages: { '': { name: 'tessera' }, ...packages } }))
}

describe('collecting the shell’s licences', () => {
  it('declares Tessera and each package it ships, with one text per licence', () => {
    project({
      'node_modules/react': { version: '18.3.1', license: 'MIT' },
      'node_modules/inherits': { version: '2.0.4', license: 'ISC' },
      'node_modules/vitest': { version: '5.0.5', license: 'MIT', dev: true },
      'node_modules/electron': { version: '45.6.1', license: 'MIT', dev: true },
      'node_modules/@tessera/ui': { link: true },
      'node_modules/a/node_modules/inherits': { version: '2.0.3', license: 'ISC' }
    })
    write('node_modules/react/LICENSE', 'MIT License\n\nCopyright (c) Meta Platforms, Inc.\n\nPermission…')
    write('node_modules/react/package.json', JSON.stringify({ homepage: 'https://react.dev/' }))
    write('node_modules/inherits/LICENSE', 'The ISC License\n\nCopyright (c) Isaac Z. Schlueter\n\nISC terms')
    write('node_modules/electron/LICENSE', 'Copyright (c) Electron contributors\n\nPermission…')

    const collected = collectShellLicenses(root)

    expect(collected.problems).toEqual([])
    expect(collected.declarations).toEqual({
      license: 'MIT',
      copyright: 'Copyright (c) 2026 Tim Almdal',
      licenseFile: 'LICENSE.txt',
      licenses: [
        { id: 'MIT', file: 'MIT.txt' },
        { id: 'ISC', file: 'ISC.txt' }
      ],
      notices: [
        { name: 'electron', license: 'MIT', version: '45.6.1', copyright: 'Copyright (c) Electron contributors' },
        { name: 'inherits', license: 'ISC', version: '2.0.3' },
        { name: 'inherits', license: 'ISC', version: '2.0.4', copyright: 'Copyright (c) Isaac Z. Schlueter' },
        {
          name: 'react',
          license: 'MIT',
          version: '18.3.1',
          copyright: 'Copyright (c) Meta Platforms, Inc.',
          url: 'https://react.dev/'
        }
      ]
    })
    // Tessera's licence is its own file, whole; each licence its packages refer to has the first package's text.
    expect(collected.files['LICENSE.txt']).toMatch(/Tim Almdal/)
    expect(collected.files['MIT.txt']).toMatch(/Electron contributors/)
    expect(collected.files['ISC.txt']).toMatch(/ISC terms/)

    const out = path.join(root, 'dist', 'licenses')
    writeShellLicenses(collected, out)
    expect(fs.readdirSync(out).sort()).toEqual(['ISC.txt', 'LICENSE.txt', 'MIT.txt', 'shell.json'])
  })

  it('says what it cannot tell: a package with no single licence, a licence with no text, no licence for Tessera', () => {
    project({
      'node_modules/dual': { version: '1.0.0', license: '(MIT OR Apache-2.0)' },
      'node_modules/bare': { version: '1.0.0', license: 'Unlicense' }
    })
    write('package.json', JSON.stringify({ name: 'tessera', version: '0.1.0' }))

    expect(collectShellLicenses(root).problems).toEqual([
      'package.json has no "license" (an SPDX id)',
      'dual@1.0.0 has no licence that is a single SPDX id ((MIT OR Apache-2.0))',
      'No package ships the text of Unlicense'
    ])
  })
})
