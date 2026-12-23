import type { CityGame, Spot } from '../../game/cityGame';
import { shortRoadName } from '../../game/roadSign';
import type { CityMap } from '../../world/mapLoader';
import type { Road } from '../../world/roadIndex';
import { type CityDrawing, clearPaper, rankOf } from './cityDrawing';
import type { MapView } from './mapView';
import { drawGoal, drawLabel, drawPlayer, drawRoute, drawSpot } from './marks';

const SPOT_RADIUS_PX = 9;
const LABELS_FROM_SCALE = { landmark: 0.25, other: 0.9 } as const;
const ROAD_NAMES_FROM_SCALE = { large: 0.35, middle: 0.7, small: 1.6 } as const;
const ROAD_LABEL_GAP_PX = { sameRoad: 320, others: 70 } as const;
const LABEL_PX = { spot: 14, road: 12 } as const;

export interface RoadLabel {
  text: string;
  rank: ReturnType<typeof rankOf>;
  x: number;
  y: number;
  /** Kemiringan di layar, selalu terbaca dari kiri ke kanan. */
  tilt: number;
}

/** Satu nama per potongan jalan, dari jalan besar ke kecil. */
export function createRoadLabels({ allRoads }: CityMap): RoadLabel[] {
  const labels = allRoads.filter(({ name }) => name).map(labelOf);
  const order = { large: 0, middle: 1, small: 2 };
  return labels.sort((a, b) => order[a.rank] - order[b.rank]);
}

function labelOf(road: Road): RoadLabel {
  const { points, name } = road;
  const middle = Math.max(2, Math.floor(points.length / 4) * 2);
  const [ax, ay] = [points[middle - 2]!, points[middle - 1]!];
  const [bx, by] = [points[middle]!, points[middle + 1]!];
  const tilt = Math.atan(-(by - ay) / (bx - ax || 1e-6));
  return { text: shortRoadName(name), rank: rankOf(road), x: (ax + bx) / 2, y: (ay + by) / 2, tilt };
}

export interface MapPicture {
  drawing: CityDrawing;
  labels: readonly RoadLabel[];
  game: CityGame;
  selected: Spot | null;
  /** Garis yang ditampilkan: calon rute, atau rute yang sedang diikuti. */
  route: ArrayLike<number> | null;
}

export function drawMap(canvas: HTMLCanvasElement, view: MapView, picture: MapPicture): void {
  const pen = canvas.getContext('2d')!;
  const ratio = Math.min(2, devicePixelRatio);
  const { clientWidth: width, clientHeight: height } = canvas;
  const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  const { x, y, scale } = view;
  const s = scale * ratio;
  clearPaper(pen);
  pen.setTransform(s, 0, 0, -s, w / 2 - x * s, h / 2 + y * s);
  picture.drawing.paint(pen);
  if (picture.route) drawRoute(pen, picture.route, 1 / scale);
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  const toScreen = (at: { x: number; y: number }) =>
    [width / 2 + (at.x - x) * scale, height / 2 - (at.y - y) * scale] as const;
  const isSeen = (sx: number, sy: number) => sx > -40 && sy > -40 && sx < width + 40 && sy < height + 40;
  drawRoadNames(pen, picture.labels, scale, toScreen, isSeen);
  drawSpots(pen, picture, scale, toScreen);
  const player = picture.game.drive.session.visual;
  drawPlayer(pen, ...toScreen(player), Math.PI / 2 - player.yaw, 11);
}

type ToScreen = (at: { x: number; y: number }) => readonly [number, number];

function drawRoadNames(
  pen: CanvasRenderingContext2D,
  labels: readonly RoadLabel[],
  scale: number,
  toScreen: ToScreen,
  isSeen: (x: number, y: number) => boolean,
): void {
  const taken: Array<{ text: string; x: number; y: number }> = [];
  for (const label of labels) {
    if (scale < ROAD_NAMES_FROM_SCALE[label.rank]) continue;
    const at = toScreen(label);
    if (!isSeen(...at)) continue;
    const isCrowded = taken.some(({ text, x, y }) => {
      const gap = text === label.text ? ROAD_LABEL_GAP_PX.sameRoad : ROAD_LABEL_GAP_PX.others;
      return Math.hypot(x - at[0], y - at[1]) < gap;
    });
    if (isCrowded) continue;
    taken.push({ text: label.text, x: at[0], y: at[1] });
    pen.save();
    pen.translate(...at);
    pen.rotate(label.tilt);
    drawLabel(pen, label.text, 0, 0, LABEL_PX.road, 500);
    pen.restore();
  }
}

function drawSpots(
  pen: CanvasRenderingContext2D,
  { game, selected }: MapPicture,
  scale: number,
  toScreen: ToScreen,
): void {
  for (const spot of game.spots) {
    const [x, y] = toScreen(spot);
    drawSpot(pen, spot, x, y, SPOT_RADIUS_PX);
    const from = spot.kind === 'landmark' ? LABELS_FROM_SCALE.landmark : LABELS_FROM_SCALE.other;
    if (scale >= from && spot !== selected) drawLabel(pen, spot.name, x, y + 20, LABEL_PX.spot);
  }
  if (!selected) return;
  const [x, y] = toScreen(selected);
  drawGoal(pen, x, y, SPOT_RADIUS_PX);
  drawLabel(pen, selected.name, x, y + 22, LABEL_PX.spot + 2, 750);
}

/** Tempat di bawah ketukan, atau `null`. */
export function spotAt(spots: readonly Spot[], view: MapView, right: number, below: number): Spot | null {
  const reach = 26;
  const gap = ({ x, y }: Spot) =>
    Math.hypot((x - view.x) * view.scale - right, (view.y - y) * view.scale - below);
  const [nearest] = [...spots].sort((a, b) => gap(a) - gap(b));
  return nearest && gap(nearest) < reach ? nearest : null;
}
