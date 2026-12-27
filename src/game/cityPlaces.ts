import { fromSite, SITE_SETBACK_M, type Site } from '../world/placeSites';
import type { Place } from '../world/places';
import { SITE_LAYOUTS } from '../world/siteLayout';
import type { City } from './city';

/** Tujuannya jalan masuk, bukan tengah petak. */
function placeOf(site: Site, road: string): Place {
  const { id, name, kind } = site;
  const [doorX, doorY] = fromSite(site, SITE_LAYOUTS[site.form].depth / 2 + SITE_SETBACK_M, 0);
  const at = { x: site.x, y: site.y, doorX, doorY };
  return {
    id,
    name,
    short: name,
    also: [],
    kind,
    isLandmark: false,
    rank: 2,
    road,
    topM: 0,
    outline: null,
    ...at,
  };
}

/** Tempat dari OSM ditambah SPBU dan bengkel yang letaknya dipilih game. */
export const placesOf = ({ map, sites }: City): Place[] => [
  ...map.places,
  ...sites.map((site) => placeOf(site, map.roads.nearest(site.x, site.y)?.road.name ?? '')),
];
