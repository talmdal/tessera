import sharp from 'sharp'

type SharpPipeline = ReturnType<typeof sharp>

export function optimizeSmallIcon(
  image: SharpPipeline,
  size: number
): SharpPipeline {
  if (size > 32) {
    return image
  }

  return image
    .modulate({
      brightness: 1.08,
      saturation: 1.12
    })
    .sharpen({
      sigma: 1.6
    })
}

export async function resizePng(
  source: string,
  size: number
): Promise<Buffer> {
  return optimizeSmallIcon(
    sharp(source).resize(size, size, {
      kernel: sharp.kernel.lanczos3,
      fit: 'contain'
    }),
    size
  )
    .png()
    .toBuffer()
}

export async function resizeSvg(
  source: string,
  size: number
): Promise<Buffer> {
  return optimizeSmallIcon(
    sharp(source, {
      density: 512
    }).resize(size, size, {
      kernel: sharp.kernel.lanczos3
    }),
    size
  )
    .png()
    .toBuffer()
}
