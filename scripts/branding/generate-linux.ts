import fs from 'node:fs/promises'
import path from 'node:path'

import { OUTPUT, SOURCE } from './asset-paths.ts'
import {
  resizePng,
  resizeSvg
} from './image-utils.ts'

export async function generateLinux(): Promise<void> {
  await fs.mkdir(
    OUTPUT.linux,
    { recursive: true }
  )

  const svgSizes = [16, 20, 24, 32]
  const pngSizes = [48, 64, 128, 256, 512]

  for (const size of svgSizes) {
    const source =
      size === 16
        ? SOURCE.x16
        : size === 20
          ? SOURCE.x20
          : size === 24
            ? SOURCE.x24
            : SOURCE.x32

    const buffer =
      await resizeSvg(source, size)

    await fs.writeFile(
      path.join(
        OUTPUT.linux,
        `${size}x${size}.png`
      ),
      buffer
    )
  }

  for (const size of pngSizes) {
    const buffer =
      await resizePng(
        SOURCE.master,
        size
      )

    await fs.writeFile(
      path.join(
        OUTPUT.linux,
        `${size}x${size}.png`
      ),
      buffer
    )
  }
}