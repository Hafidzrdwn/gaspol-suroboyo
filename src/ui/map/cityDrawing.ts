import type { RoadClass } from '../../world/mapFormat';
import type { CityMap } from '../../world/mapLoader';
import type { Place, TownKind } from '../../world/places';
import type { Road } from '../../world/roadIndex';

type Pen = CanvasRenderingContext2D;
type Rank = 'small' | 'middle' | 'large';

const PAPER = '#f4f7f6';
const WATER = '#a5cbdc';
/** Tapak gedung penting dan taman. */
const GROUNDS = { landmark: '#9cc7b4', park: '#cfe3cf', building: '#e4d0a4' } as const;
/** Jalan kecil digambar lebih dulu, supaya jalan besar tidak terpotong di simpang. */
const STYLES: Record<Rank, { widthM: number; color: string }> = {
  small: { widthM: 5, color: '#d3dadb' },
  middle: { widthM: 10, color: '#b4c0c4' },
  large: { widthM: 15, color: '#8c9ca2' },
};
const RANKS: Partial<Record<RoadClass, Rank>> = {
  tertiary: 'middle',
  secondary: 'large',
  primary: 'large',
  trunk: 'large',
  motorway: 'large',
};
export const rankOf = ({ cls }: Road): Rank => RANKS[cls] ?? 'small';

export interface CityDrawing {
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  /** Kanvas harus sudah memakai satuan meter dengan y ke utara. */
  paint(pen: Pen): void;
}

export function trace(path: Path2D | Pen, points: ArrayLike<number>): void {
  path.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) path.lineTo(points[i]!, points[i + 1]!);
}

function close(path: Path2D, ring: ArrayLike<number>): void {
  trace(path, ring);
  path.closePath();
}

const PARKS: readonly TownKind[] = ['park', 'cemetery'];

function groundOf({ isLandmark, kind, rank }: Place): keyof typeof GROUNDS | null {
  if (isLandmark) return 'landmark';
  if (PARKS.includes(kind)) return 'park';
  return rank === 1 ? 'building' : null;
}

function boundsOf({ manifests }: CityMap): CityDrawing['bounds'] {
  const all = manifests.map(({ bounds }) => bounds);
  return {
    minX: Math.min(...all.map(({ minX }) => minX)),
    minY: Math.min(...all.map(({ minY }) => minY)),
    maxX: Math.max(...all.map(({ maxX }) => maxX)),
    maxY: Math.max(...all.map(({ maxY }) => maxY)),
  };
}

/** Air, tapak, dan semua jalan, disusun sekali lalu dipakai peta kecil dan peta penuh. */
export function createCityDrawing(map: CityMap): CityDrawing {
  const roads: Record<Rank, Path2D> = { small: new Path2D(), middle: new Path2D(), large: new Path2D() };
  for (const road of map.allRoads) trace(roads[rankOf(road)], road.points);
  const grounds = { park: new Path2D(), building: new Path2D(), landmark: new Path2D() };
  for (const place of map.places) {
    const ground = groundOf(place);
    if (ground && place.outline) close(grounds[ground], place.outline);
  }
  const water = new Path2D();
  for (const ring of map.water) close(water, ring);
  return {
    bounds: boundsOf(map),
    paint(pen) {
      pen.fillStyle = WATER;
      pen.fill(water, 'evenodd');
      for (const ground of ['park', 'building', 'landmark'] as const) {
        pen.fillStyle = GROUNDS[ground];
        pen.fill(grounds[ground]);
      }
      pen.lineCap = 'round';
      pen.lineJoin = 'round';
      for (const rank of ['small', 'middle', 'large'] as const) {
        pen.lineWidth = STYLES[rank].widthM;
        pen.strokeStyle = STYLES[rank].color;
        pen.stroke(roads[rank]);
      }
    },
  };
}

export function clearPaper(pen: Pen): void {
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.fillStyle = PAPER;
  pen.fillRect(0, 0, pen.canvas.width, pen.canvas.height);
}
