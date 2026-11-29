import fs from 'node:fs/promises'
import path from 'node:path'

import { Icns, IcnsImage }
  from '@fiahfy/icns'

import { OUTPUT, SOURCE }
  from './asset-paths.ts'

import {
  resizePng,
  resizeSvg
} from './image-utils.ts'

export async function generateMacOS(): Promise<void> {
  await fs.mkdir(
    OUTPUT.macos,
    { recursive: true }
  )

  const icns = new Icns()

  const assets = [
    { buffer: await resizeSvg(SOURCE.x16, 16), osType: 'icp4' },
    { buffer: await resizeSvg(SOURCE.x32, 32), osType: 'icp5' },
    { buffer: await resizePng(SOURCE.master, 64), osType: 'icp6' },
    { buffer: await resizePng(SOURCE.master, 128), osType: 'ic07' },
    { buffer: await resizePng(SOURCE.master, 256), osType: 'ic08' },
    { buffer: await resizePng(SOURCE.master, 512), osType: 'ic09' },
    { buffer: await resizePng(SOURCE.master, 1024), osType: 'ic10' }
  ] as const

  for (const asset of assets) {
    icns.append(
      IcnsImage.fromPNG(
        asset.buffer,
        asset.osType
      )
    )
  }

  await fs.writeFile(
    path.join(
      OUTPUT.macos,
      'tessera.icns'
    ),
    icns.data
  )
}