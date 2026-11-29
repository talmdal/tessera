import { generateLinux }
  from './branding/generate-linux.ts'

import { generateWindows }
  from './branding/generate-windows.ts'

import { generateMacOS }
  from './branding/generate-macos.ts'

import { generateWeb }
  from './branding/generate-web.ts'

import { generateLogo }
  from './branding/generate-logo.ts'

async function main(): Promise<void> {
  console.log(
    'Generating Tessera branding assets...'
  )

  await Promise.all([
    generateLinux(),
    generateWindows(),
    generateMacOS(),
    generateWeb(),
    generateLogo()
  ])

  console.log(
    'Branding assets generated.'
  )
}

await main()
