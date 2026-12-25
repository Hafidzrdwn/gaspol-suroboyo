import type { PropKind } from './mapFormat';

/** `v` ke arah jalan dan `u` ke kiri kalau menghadap jalan, dalam meter dari tengah petak. */
export interface Plot {
  u: readonly [from: number, to: number];
  v: readonly [from: number, to: number];
}

interface SiteProp {
  kind: PropKind;
  form: number;
  u: number;
  v: number;
  /** Arah hadap terhadap jalan, 0 menghadap ke aspal. */
  turn: number;
}

interface SiteLayout {
  /** `depth` tegak lurus jalan, `width` sejajar jalan. */
  depth: number;
  width: number;
  /** Semua yang padat. Gambarnya memakai kotak yang sama, jadi tidak ada dinding gaib. */
  solids: Readonly<Record<string, Plot>>;
  props: readonly SiteProp[];
}

const RIGHT = -Math.PI / 2;
const bike = (form: number, u: number, v: number, turn: number): SiteProp => ({
  kind: 'parkedBike',
  form,
  u,
  v,
  turn,
});

export const STATION = {
  frontIsland: { u: [-4.2, 4.2], v: [3.9, 4.9] },
  backIsland: { u: [-4.2, 4.2], v: [-0.9, 0.1] },
  shop: { u: [-11, 1.4], v: [-8, -4.4] },
  prayerRoom: { u: [4, 8.2], v: [-8, -4.8] },
  toilets: { u: [8.2, 11], v: [-8, -5.6] },
  totem: { u: [-10.7, -10.2], v: [5.5, 7.9] },
  hedge: { u: [-3.4, 3.4], v: [8.3, 9.1] },
} as const satisfies Record<string, Plot>;

export const KIOSK = {
  frontIsland: { u: [-2.5, 2.5], v: [-0.45, 0.45] },
  totem: { u: [-6.4, -5.9], v: [1.9, 4.3] },
} as const satisfies Record<string, Plot>;

export const WORKSHOP = {
  back: { u: [-4.3, 4.3], v: [-4, -3.8] },
  left: { u: [4.1, 4.3], v: [-4, -0.4] },
  right: { u: [-4.3, -4.1], v: [-4, -0.4] },
} as const satisfies Record<string, Plot>;

export type SiteForm = 'station' | 'kiosk' | 'workshop';

export const SITE_LAYOUTS: Record<SiteForm, SiteLayout> = {
  station: {
    depth: 16,
    width: 22,
    solids: STATION,
    props: [
      bike(1, 1.2, 3.1, RIGHT),
      bike(0, 5.4, 2.8, RIGHT),
      bike(3, 7.3, 3, RIGHT),
      bike(2, 9.2, 2.7, RIGHT),
      bike(0, 2.2, -5.6, Math.PI),
      bike(1, 3.1, -5.5, Math.PI + 0.2),
      { kind: 'cone', form: 1, u: 4.3, v: 8.7, turn: 0 },
      { kind: 'cone', form: 1, u: -4.3, v: 8.7, turn: 0 },
    ],
  },
  kiosk: {
    depth: 9,
    width: 13,
    solids: KIOSK,
    props: [bike(3, 4.2, 1.6, RIGHT), bike(0, 6, 1.5, RIGHT)],
  },
  workshop: {
    depth: 8,
    width: 9,
    solids: WORKSHOP,
    props: [bike(2, 3.6, 1.9, Math.PI + 0.3), bike(0, -3.5, 1.7, Math.PI - 0.2)],
  },
};
