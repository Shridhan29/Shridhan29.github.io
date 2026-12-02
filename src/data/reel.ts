/**
 * The screenshots on the wall that opens Work, by row. Shared by the page's
 * flat wall (`Reel`) and the 3D one that replaces it where the scene runs
 * (`src/canvas/ReelWall.tsx`). AVIF only: the WebP files of these folders are
 * the 3D layers' textures, which the phase3 checks expect to wait.
 */
export type Tile = { src: string; phone?: boolean }

const web = (dir: string, slug: string): Tile => ({ src: `/img/${dir}/${slug}-800.avif` })
const phone = (slug: string): Tile => ({ src: `/img/truuna/${slug}-420.avif`, phone: true })

export const ROWS: Tile[][] = [
  [
    web('aashman.in', '02-home'),
    web('dms', '02-point-of-sale'),
    web('urja', '02-category'),
    web('aashman.in', '05-products'),
    web('dms', '03-dashboard'),
  ],
  [
    phone('01-language'),
    web('urja', '03-language'),
    phone('02-login-otp'),
    phone('03-configurator'),
    web('aashman.in', '04-services'),
    phone('04-booking-summary'),
    phone('05-order-timeline'),
  ],
  [
    web('dms', '04-admin'),
    web('urja', '04-tour-options'),
    web('aashman.in', '03-about'),
    web('urja', '05-tour-progress'),
    web('dms', '01-login'),
  ],
]
