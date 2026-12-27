import type { CityGame } from '../../game/cityGame';
import { destination } from '../../game/guide';
import { settings } from '../../game/saveGame';
import { isEnergyLow } from '../../sim/energy';
import type { Place } from '../../world/places';
import { type CityDrawing, clearPaper } from './cityDrawing';
import { drawGoal, drawLabel, drawPlayer, drawRoute, drawSpot, fontOf } from './marks';
import { type Nearby, pickNearby } from './nearby';

const SHEET_PX_PER_M = 0.75;
const VIEW_RADIUS_M = 150;
/** Pemain sedikit di bawah tengah, supaya jalan di depan lebih banyak terlihat. */
const PLAYER_DOWN = 0.2;
const RIM = 0.88;
const LABEL_PX = 11;
/** Nama yang mepet tepi terpotong lingkaran, jadi dilewati. */
const NAME_RIM = 0.94;
/** Peta kecil di HP hanya 104 px, jadi isinya lebih sedikit. */
const LARGE_FROM_PX = 140;
const ROOM = { small: { icons: 6, names: 1 }, large: { icons: 12, names: 2 } } as const;

const roomOf = (mapPx: number) => ROOM[mapPx < LARGE_FROM_PX ? 'small' : 'large'];
const iconRadiusPx = (mapPx: number) => Math.max(6.5, mapPx * 0.05);
/** Pemain digambar di bawah tengah, jadi yang di depannya terlihat lebih jauh. */
const REACH_M = VIEW_RADIUS_M * (1 + PLAYER_DOWN);

export const nearbyOf = (places: readonly Place[], at: { x: number; y: number }, mapPx: number): Nearby =>
  pickNearby(places, at, {
    radiusM: REACH_M,
    gapM: (iconRadiusPx(mapPx) * 2.3 * VIEW_RADIUS_M * 2) / mapPx,
    max: roomOf(mapPx).icons,
  });

/** Seluruh kota digambar sekali. Setelah itu lembarnya tinggal digeser dan diputar. */
export function drawSheet({ bounds, paint }: CityDrawing): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = Math.ceil((bounds.maxX - bounds.minX) * SHEET_PX_PER_M);
  sheet.height = Math.ceil((bounds.maxY - bounds.minY) * SHEET_PX_PER_M);
  const pen = sheet.getContext('2d')!;
  const s = SHEET_PX_PER_M;
  pen.setTransform(s, 0, 0, -s, -bounds.minX * s, bounds.maxY * s);
  paint(pen);
  return sheet;
}

function fitToScreen(canvas: HTMLCanvasElement): number {
  const size = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio));
  if (canvas.width !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  return size;
}

interface Placed {
  right: number;
  below: number;
  isInside: boolean;
}

interface Picture {
  sheet: HTMLCanvasElement;
  bounds: CityDrawing['bounds'];
  game: CityGame;
  nearby: Nearby;
}

export function drawMiniMap(canvas: HTMLCanvasElement, { sheet, bounds, game, nearby }: Picture): void {
  const pen = canvas.getContext('2d')!;
  const size = fitToScreen(canvas);
  const half = size / 2;
  const scale = half / VIEW_RADIUS_M;
  const down = half * PLAYER_DOWN;
  const { x, y, yaw } = game.drive.session.visual;
  // Arah hadap pemain selalu ke atas layar.
  const [c, s] = [Math.sin(yaw) * scale, Math.cos(yaw) * scale];
  clearPaper(pen);
  pen.setTransform(c, -s, -s, -c, half - c * x + s * y, half + down + s * x + c * y);
  const { minX, minY, maxX, maxY } = bounds;
  pen.save();
  pen.translate(minX, maxY);
  pen.scale(1, -1);
  pen.drawImage(sheet, 0, 0, maxX - minX, maxY - minY);
  pen.restore();
  const ratio = size / canvas.clientWidth;
  drawRoute(pen, game.guide.ahead, ratio / scale);
  pen.setTransform(1, 0, 0, 1, 0, 0);
  /** Letak di layar. Yang di luar lingkaran ditahan di tepinya. */
  const place = (at: { x: number; y: number }): Placed => {
    const [dx, dy] = [at.x - x, at.y - y];
    const [right, below] = [dx * c - dy * s, down - dx * s - dy * c];
    const fit = Math.min(1, (half * RIM) / Math.hypot(right, below));
    return { right: half + right * fit, below: half + below * fit, isInside: fit === 1 };
  };
  drawPlaces(pen, game, nearby, place, ratio);
  const goal = destination.value;
  if (goal) {
    const { right, below } = place(goal);
    drawGoal(pen, right, below, size * 0.045);
  }
  drawPlayer(pen, half, half + down, 0, size * 0.07);
}

function drawPlaces(
  pen: CanvasRenderingContext2D,
  { drive, help }: CityGame,
  { near, far }: Nearby,
  place: (at: { x: number; y: number }) => Placed,
  ratio: number,
): void {
  const { width } = pen.canvas;
  const radius = iconRadiusPx(width / ratio) * ratio;
  const atRim: Placed[] = [];
  for (const landmark of far) {
    const at = place(landmark);
    if (atRim.some(({ right, below }) => Math.hypot(at.right - right, at.below - below) < radius * 2))
      continue;
    atRim.push(at);
    drawSpot(pen, landmark, at.right, at.below, radius * 0.8);
  }
  const { state, visual } = drive.session;
  // Saat bensin menipis, SPBU terdekat tetap ditunjukkan walau di luar lingkaran.
  const station = isEnergyLow(state) ? help.nearest('fuel', visual) : null;
  if (station) {
    const { right, below } = place(station);
    drawSpot(pen, { kind: 'fuel', isLandmark: false }, right, below, radius);
  }
  const inside = near.map((of) => ({ of, ...place(of) })).filter(({ isInside }) => isInside);
  for (const { of, right, below } of inside.toReversed()) drawSpot(pen, of, right, below, radius);
  const names = settings.peek().placeNames;
  if (names === 'off') return;
  const away = ({ of }: { of: Place }) => Math.hypot(of.x - visual.x, of.y - visual.y);
  const named = inside.filter(({ of }) => names === 'all' || of.rank < 3).sort((a, b) => away(a) - away(b));
  drawNames(pen, named, radius, ratio);
}

function drawNames(
  pen: CanvasRenderingContext2D,
  named: ReadonlyArray<Placed & { of: Place }>,
  radius: number,
  ratio: number,
): void {
  const half = pen.canvas.width / 2;
  const { names: max } = roomOf(pen.canvas.width / ratio);
  const size = LABEL_PX * ratio;
  /** Baris yang sudah terpakai. Yang pertama milik panah pemain. */
  const taken = [half * (1 + PLAYER_DOWN)];
  pen.font = fontOf(size);
  for (const { of, right, below } of named) {
    if (taken.length > max) return;
    const y = below + radius + size * 0.75;
    const reach = Math.abs(right - half) + pen.measureText(of.short).width / 2;
    if (
      Math.hypot(reach, y - half) > half * NAME_RIM ||
      taken.some((other) => Math.abs(other - y) < size * 1.3)
    )
      continue;
    taken.push(y);
    drawLabel(pen, of.short, right, y, size);
  }
}
