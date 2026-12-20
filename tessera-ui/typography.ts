// Font roles for views: the variants a view picks text by, and emphasis within a role.
// A view names what its text is for, never a font, size or weight. See docs/font-roles-design.md.
import type { CSSProperties } from 'react'
import type { Theme } from '@mui/material'
import type { SystemStyleObject } from '@mui/system'

// The shell's roles, as MUI typography variants: `<Typography variant="register">` and `sx={{ typography: 'figures' }}`.
// `caption` is already one of MUI's variants, and the shell makes it the caption role.
declare module '@mui/material/styles' {
  interface TypographyVariants {
    title: CSSProperties
    heading: CSSProperties
    body: CSSProperties
    small: CSSProperties
    label: CSSProperties
    control: CSSProperties
    menu: CSSProperties
    register: CSSProperties
    figures: CSSProperties
    code: CSSProperties
  }
  interface TypographyVariantsOptions {
    title?: CSSProperties
    heading?: CSSProperties
    body?: CSSProperties
    small?: CSSProperties
    label?: CSSProperties
    control?: CSSProperties
    menu?: CSSProperties
    register?: CSSProperties
    figures?: CSSProperties
    code?: CSSProperties
  }
}

declare module '@mui/material/Typography' {
  interface TypographyPropsVariantOverrides {
    title: true
    heading: true
    body: true
    small: true
    label: true
    control: true
    menu: true
    register: true
    figures: true
    code: true
  }
}

/** The weight of a role's `strong` form: at least two steps bolder, and never lighter than semibold. */
export function strongWeight(weight: number): number {
  return Math.min(900, Math.max(weight + 200, 600))
}

export interface RoleSxOptions {
  /** The role's emphasised form: bolder than its own weight. The only way a view asks for emphasis. */
  strong?: boolean
}

/**
 * The style of a font role, for `sx`: the shell's roles (`'register'`) or a plugin's (`'charts.axis'`). An
 * unknown role, such as one from a plugin that isn't loaded, gets `body`. Combine it with other styles in an `sx`
 * array; a later entry wins.
 *
 * ```tsx
 * <Typography variant="body" sx={roleSx('body', { strong: true })}>Household</Typography>
 * <TableCell sx={[roleSx('figures', { strong: differs }), { color: 'warning.main' }]}>…</TableCell>
 * ```
 */
export function roleSx(
  role: string,
  { strong = false }: RoleSxOptions = {}
): (theme: Theme) => SystemStyleObject<Theme> {
  return theme => {
    const variants = theme.typography as unknown as Record<string, CSSProperties | undefined>
    const style = variants[role] ?? variants.body ?? {}
    if (!strong) return { ...style } as never
    const weight = typeof style.fontWeight === 'number' ? style.fontWeight : Number(style.fontWeight) || 400
    return { ...style, fontWeight: strongWeight(weight) } as never
  }
}
