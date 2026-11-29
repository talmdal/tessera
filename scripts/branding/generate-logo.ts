import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

import { OUTPUT, SOURCE } from './asset-paths.ts'

export async function generateLogo(): Promise<void> {
  await fs.mkdir(
    OUTPUT.logo,
    { recursive: true }
  )

  await fs.copyFile(
    SOURCE.logo,
    path.join(
      OUTPUT.logo,
      'tessera-logo.svg'
    )
  )

  for (const size of [512, 1024]) {
    await sharp(SOURCE.logo)
      .resize(size, size, {
        kernel: sharp.kernel.lanczos3
      })
      .png()
      .toFile(
        path.join(
          OUTPUT.logo,
          `tessera-logo-${size}.png`
        )
      )
  }
}
