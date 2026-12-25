import { SITE_SETBACK_M, type Site } from '../../world/placeSites';
import { SITE_LAYOUTS, type SiteForm } from '../../world/siteLayout';
import { addKiosk, addStation } from './fuelParts';
import type { Frame, Sheets } from './partSheet';
import { addWorkshop } from './workshopParts';

const PAVING = 25;
/** Di antara trotoar dan aspal, supaya keduanya tidak berkedip. */
const PAVING_M = [-0.18, 0.012] as const;

export interface Kit {
  frame: Frame;
  near: Sheets;
  far: Sheets;
}

const BUILD: Record<SiteForm, (kit: Kit) => void> = {
  station: addStation,
  kiosk: addKiosk,
  workshop: addWorkshop,
};

/** SPBU atau bengkel, digabung ke mesh chunk tempatnya berdiri. */
export function addSiteParts(site: Site, center: readonly [number, number], near: Sheets, far: Sheets): void {
  const [c, s] = [Math.cos(site.yaw), Math.sin(site.yaw)];
  const frame: Frame = {
    x: (site.x - center[0]) * 100,
    y: (site.y - center[1]) * 100,
    along: [-s, c],
    out: [c, s],
  };
  const { depth, width } = SITE_LAYOUTS[site.form];
  const floor = { u: [-width / 2, width / 2], v: [-depth / 2, depth / 2 + SITE_SETBACK_M] } as const;
  far.floor.block(frame, { ...floor, z: PAVING_M }, PAVING, true);
  BUILD[site.form]({ frame, near, far });
}
