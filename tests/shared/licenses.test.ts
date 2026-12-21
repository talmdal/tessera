// Licence declarations: checking them, splitting a licence from its copyright lines, and grouping the list.
import { describe, expect, it } from 'vitest'
import { firstCopyrightLine, licenseDeclarationProblems, splitCopyright } from '../../shared/licenses/declarations'
import { assembleLicenses, type LicenseSource } from '../../shared/licenses/list'
import { parseManifest } from '../../shared/plugins/manifest'

const MIT_BODY = 'Permission is hereby granted, free of charge, to any person obtaining a copy.'

describe('splitting a licence from its copyright lines', () => {
  it('takes the copyright from under the title, and keeps the title', () => {
    expect(splitCopyright(`MIT License\n\nCopyright (c) 2026 Tim Almdal\n\n${MIT_BODY}\n`)).toEqual({
      copyright: ['Copyright (c) 2026 Tim Almdal'],
      body: `MIT License\n\n${MIT_BODY}`
    })
  })

  it('takes a copyright line in the same paragraph as the title', () => {
    expect(splitCopyright(`The MIT License (MIT)\nCopyright (c) 2015 Dmitry Ivanov\n\n${MIT_BODY}`)).toEqual({
      copyright: ['Copyright (c) 2015 Dmitry Ivanov'],
      body: `The MIT License (MIT)\n\n${MIT_BODY}`
    })
  })

  it('takes several copyright lines, and the rule under them, but leaves a title’s rule', () => {
    const text =
      'Software License Agreement (BSD License)\n=====\n\nCopyright (c) 2015, Yahoo! Inc.\nCopyright © 2016 Someone\n-----\n\nRedistribution is permitted.'
    expect(splitCopyright(text)).toEqual({
      copyright: ['Copyright (c) 2015, Yahoo! Inc.', 'Copyright © 2016 Someone'],
      body: 'Software License Agreement (BSD License)\n=====\n\nRedistribution is permitted.'
    })
  })

  it('takes a font’s copyright line from the top of its OFL file', () => {
    const text =
      "Copyright 2010-2022 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'.\r\n\r\nThis Font Software is licensed under the SIL Open Font License, Version 1.1.\r\n"
    expect(splitCopyright(text)).toEqual({
      copyright: ["Copyright 2010-2022 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'."],
      body: 'This Font Software is licensed under the SIL Open Font License, Version 1.1.'
    })
  })

  it('leaves a "copyright" in the terms alone', () => {
    const text = `MIT License\n\n${MIT_BODY}\n\nCopyright notices must be kept.`
    expect(splitCopyright(text)).toEqual({ copyright: [], body: text })
  })

  it('finds a copyright line further down, for a licence that puts it there', () => {
    const text =
      'Node.js is licensed for use as follows:\n\n"""\nCopyright Node.js contributors.\n\nThe above copyright notice…'
    expect(firstCopyrightLine(text)).toBe('Copyright Node.js contributors.')
    expect(firstCopyrightLine('Original Library\n  - Copyright (c) Marak Squires')).toBe('Copyright (c) Marak Squires')
    expect(firstCopyrightLine(MIT_BODY)).toBeUndefined()
  })
})

describe('checking licence declarations', () => {
  it('takes well-formed declarations', () => {
    expect(
      licenseDeclarationProblems({
        license: 'MIT',
        copyright: 'Copyright 2026 Ledger',
        licenseFile: 'LICENSE',
        licenses: [{ id: 'OFL-1.1', file: 'fonts/OFL.txt' }],
        notices: [{ name: 'chart.js', license: 'MIT', version: '4.0.0', url: 'https://chartjs.org' }]
      })
    ).toEqual([])
  })

  it.each([
    [{ license: 'MIT OR Apache-2.0' }, 'license must be an SPDX id'],
    [{ licenseFile: '../LICENSE' }, "licenseFile must be a path inside the plugin's folder"],
    [{ licenses: {} }, 'licenses must be an array'],
    [{ licenses: [{ id: 'MIT', file: '../LICENSE' }] }, "licenses[0].file must be a path inside the plugin's folder"],
    [{ licenses: [{ id: 'MIT', file: '/etc/passwd' }] }, "licenses[0].file must be a path inside the plugin's folder"],
    [{ licenses: [{ id: 'MIT', file: 'L', url: 'x' }] }, 'licenses[0] has an unknown field "url"'],
    [{ notices: [{ license: 'MIT' }] }, 'notices[0] needs a name'],
    [{ notices: [{ name: 'x', license: '' }] }, 'notices[0].license must be an SPDX id'],
    [{ notices: [{ name: 'x', license: 'MIT', version: 4 }] }, 'notices[0].version must be text']
  ])('refuses %j', (raw, problem) => {
    expect(licenseDeclarationProblems(raw)).toContain(problem)
  })

  it('refuses a manifest with a malformed licence field', () => {
    const manifest = { id: 'ledger', name: 'Ledger', version: '1.0.0', privileged: { entry: 'p.js' } }
    expect(parseManifest({ ...manifest, license: 'MIT' }).license).toBe('MIT')
    expect(() => parseManifest({ ...manifest, licenses: [{ id: 'MIT' }] })).toThrow(
      /Manifest "ledger": licenses\[0\]\.file/
    )
  })
})

const source = (over: Partial<LicenseSource> & Pick<LicenseSource, 'name'>): LicenseSource => ({
  kind: 'plugin',
  bundled: false,
  declarations: {},
  readText: () => undefined,
  ...over
})

const LICENSE = `MIT License\n\nCopyright (c) 2026 Tim Almdal\n\n${MIT_BODY}`

const TESSERA = source({
  name: 'Tessera',
  version: '0.1.0',
  kind: 'application',
  bundled: true,
  declarations: {
    license: 'MIT',
    copyright: 'Copyright (c) 2026 Tim Almdal',
    licenseFile: 'LICENSE.txt',
    licenses: [
      { id: 'MIT', file: 'MIT.txt' },
      { id: 'ISC', file: 'ISC.txt' }
    ],
    notices: [
      { name: 'react', license: 'MIT', version: '18.3.1', copyright: 'Copyright (c) Meta' },
      { name: 'inherits', license: 'ISC', version: '2.0.4' }
    ]
  },
  readText: file =>
    ({ 'LICENSE.txt': LICENSE, 'MIT.txt': `MIT License\n\nCopyright (c) Meta\n\n${MIT_BODY}`, 'ISC.txt': 'ISC terms' })[
      file
    ]
})

describe('the licence list', () => {
  it('keeps Tessera’s own licence apart, whole, as the one it is under rather than one it refers to', () => {
    const { application, groups } = assembleLicenses([TESSERA], [])

    expect(application).toEqual({
      name: 'Tessera',
      version: '0.1.0',
      license: 'MIT',
      copyright: 'Copyright (c) 2026 Tim Almdal',
      text: LICENSE
    })
    expect(groups.flatMap(g => g.items).map(i => i.name)).not.toContain('Tessera')
  })

  it('groups the rest by licence, by id, with each text once and no copyright lines in it', () => {
    const { groups } = assembleLicenses([TESSERA], [])

    expect(groups.map(g => g.license)).toEqual(['ISC', 'MIT'])
    expect(groups[1]).toEqual({
      license: 'MIT',
      text: `MIT License\n\n${MIT_BODY}`,
      items: [{ name: 'react', kind: 'library', version: '18.3.1', copyright: 'Copyright (c) Meta' }]
    })
  })

  it('lists a font under the licence its plugin declares, and the plugin’s text only if no one declared it first', () => {
    const fonts = source({
      name: 'Tessera Fonts',
      bundled: true,
      declarations: { licenses: [{ id: 'OFL-1.1', file: 'OFL.txt' }] },
      readText: () => 'Copyright 2016 The Inter Project Authors\n\nThis Font Software is licensed under the OFL.'
    })
    const { groups } = assembleLicenses(
      [TESSERA, fonts],
      [
        {
          family: 'Inter',
          license: 'OFL-1.1',
          copyright: 'Copyright 2016 The Inter Project Authors',
          from: 'Tessera Fonts'
        }
      ]
    )

    const ofl = groups.find(g => g.license === 'OFL-1.1')!
    expect(ofl.text).toBe('This Font Software is licensed under the OFL.')
    // A bundled plugin is part of Tessera: only its font is listed, not the plugin.
    expect(ofl.items).toEqual([
      { name: 'Inter', kind: 'font', copyright: 'Copyright 2016 The Inter Project Authors', from: 'Tessera Fonts' }
    ])
  })

  it('lists a plugin the user installed under its licence, its libraries as from it, and one without a licence last', () => {
    const { groups } = assembleLicenses(
      [
        TESSERA,
        source({
          name: 'Charts',
          version: '2.0.0',
          declarations: { license: 'Apache-2.0', notices: [{ name: 'chart.js', license: 'MIT', version: '4.0.0' }] }
        }),
        source({ name: 'Mystery', version: '0.0.1' })
      ],
      []
    )

    expect(groups.map(g => g.license)).toEqual(['Apache-2.0', 'ISC', 'MIT', undefined])
    expect(groups[0]).toEqual({ license: 'Apache-2.0', items: [{ name: 'Charts', kind: 'plugin', version: '2.0.0' }] })
    expect(groups[2].items).toContainEqual({ name: 'chart.js', kind: 'library', version: '4.0.0', from: 'Charts' })
    expect(groups[3].items).toEqual([{ name: 'Mystery', kind: 'plugin', version: '0.0.1' }])
  })

  it('takes a plugin’s own licence file as its licence’s text when no one declares that one', () => {
    const { groups } = assembleLicenses(
      [
        TESSERA,
        source({
          name: 'Charts',
          declarations: { license: 'MPL-2.0', licenseFile: 'LICENSE' },
          readText: () => 'Mozilla Public License Version 2.0\n\nCopyright (c) Charts\n\nMPL terms'
        })
      ],
      []
    )

    expect(groups.find(g => g.license === 'MPL-2.0')?.text).toBe('Mozilla Public License Version 2.0\n\nMPL terms')
  })

  it('lists a thing once per source that ships it', () => {
    const twice = source({
      name: 'Twice',
      bundled: true,
      declarations: { notices: [{ name: 'react', license: 'MIT', version: '18.3.1', copyright: 'Copyright (c) Meta' }] }
    })
    const mit = (list: ReturnType<typeof assembleLicenses>) => list.groups.find(g => g.license === 'MIT')!
    expect(mit(assembleLicenses([TESSERA, twice], [])).items).toHaveLength(2) // one is Twice's own copy
    expect(mit(assembleLicenses([TESSERA, TESSERA], [])).items).toHaveLength(1)
  })
})
