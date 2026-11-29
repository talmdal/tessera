import fs from 'node:fs/promises'
import path from 'node:path'

import {
  OUTPUT,
  SOURCE
} from './asset-paths.ts'

import {
  resizePng,
  resizeSvg
} from './image-utils.ts'

export async function generateWeb(): Promise<void> {
  await fs.mkdir(
    OUTPUT.web,
    { recursive: true }
  )

  //
  // Favicons
  //

  await fs.writeFile(
    path.join(
      OUTPUT.web,
      'favicon-16.png'
    ),
    await resizeSvg(
      SOURCE.x16,
      16
    )
  )

  await fs.writeFile(
    path.join(
      OUTPUT.web,
      'favicon-32.png'
    ),
    await resizeSvg(
      SOURCE.x32,
      32
    )
  )

  //
  // Apple Touch Icon
  //

  await fs.writeFile(
    path.join(
      OUTPUT.web,
      'apple-touch-icon.png'
    ),
    await resizePng(
      SOURCE.master,
      180
    )
  )

  //
  // Android / PWA Assets
  //

  await fs.writeFile(
    path.join(
      OUTPUT.web,
      'android-chrome-192x192.png'
    ),
    await resizePng(
      SOURCE.master,
      192
    )
  )

  await fs.writeFile(
    path.join(
      OUTPUT.web,
      'android-chrome-512x512.png'
    ),
    await resizePng(
      SOURCE.master,
      512
    )
  )

  //
  // OpenGraph / Social Sharing
  //

  await fs.writeFile(
    path.join(
      OUTPUT.web,
      'og-image.png'
    ),
    await resizePng(
      SOURCE.master,
      1200
    )
  )

  //
  // Optional SVG favicon
  //

  await fs.copyFile(
    SOURCE.x32,
    path.join(
      OUTPUT.web,
      'favicon.svg'
    )
  )
}