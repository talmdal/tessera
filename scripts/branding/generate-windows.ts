import fs from 'node:fs/promises'
import path from 'node:path'
import pngToIco from 'png-to-ico'

import { OUTPUT, SOURCE } from './asset-paths.ts'
import {
  resizePng,
  resizeSvg
} from './image-utils.ts'

export async function generateWindows(): Promise<void> {
  await fs.mkdir(
    OUTPUT.windows,
    { recursive: true }
  )

  const icoBuffers = [
    await resizeSvg(SOURCE.x16, 16),
    await resizeSvg(SOURCE.x20, 20),
    await resizeSvg(SOURCE.x24, 24),
    await resizeSvg(SOURCE.x32, 32),
    await resizePng(SOURCE.master, 48),
    await resizePng(SOURCE.master, 64),
    await resizePng(SOURCE.master, 128),
    await resizePng(SOURCE.master, 256)
  ]

  const ico =
    await pngToIco(icoBuffers)

  await fs.writeFile(
    path.join(
      OUTPUT.windows,
      'tessera.ico'
    ),
    ico
  )
}