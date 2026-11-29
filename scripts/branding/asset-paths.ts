import path from 'node:path'

export const SOURCE_ROOT = path.resolve(
  'assets',
  'branding',
  'source'
)

export const OUTPUT_ROOT = path.resolve(
  'dist',
  'branding'
)

export const SOURCE = {
  master: path.join(
    SOURCE_ROOT,
    'tessera-v4-master.png'
  ),

  logo: path.join(
    SOURCE_ROOT,
    'tessera-logo-master.svg'
  ),

  x16: path.join(
    SOURCE_ROOT,
    'tessera-16-master.svg'
  ),

  x20: path.join(
    SOURCE_ROOT,
    'tessera-20-master.svg'
  ),

  x24: path.join(
    SOURCE_ROOT,
    'tessera-24-master.svg'
  ),

  x32: path.join(
    SOURCE_ROOT,
    'tessera-32-master.svg'
  )
}

export const OUTPUT = {
  windows: path.join(
    OUTPUT_ROOT,
    'windows'
  ),

  linux: path.join(
    OUTPUT_ROOT,
    'linux'
  ),

  macos: path.join(
    OUTPUT_ROOT,
    'macos'
  ),

  web: path.join(
    OUTPUT_ROOT,
    'web'
  ),

  logo: path.join(
    OUTPUT_ROOT,
    'logo'
  )
}
