import type { CityGame } from '../../game/cityGame';
import { shortRoadName } from '../../game/roadSign';
import type { CityMap } from '../../world/mapLoader';
import type { Goal } from '../../world/placeSearch';
import type { Place } from '../../world/places';
import type { Road } from '../../world/roadIndex';
import { type CityDrawing, clearPaper, rankOf } from './cityDrawing';
import type { MapView } from './mapView';
import { drawGoal, drawLabel, drawPlayer, drawRoute, drawSpot, fontOf } from './marks';
import { type DrawnSpot, NAME_BELOW_PX, SPOT_RADIUS_PX, SpotLayout } from './spotLayout';

const ROAD_NAMES_FROM_SCALE = { large: 0.35, middle: 0.7, small: 1.6 } as const;
const ROAD_LABEL_GAP_PX = { sameRoad: 320, others: 70 } as const;
const LABEL_PX = { spot: 13, road: 12, selected: 16 } as const;
const SELECTED_ABOVE_PX = 25;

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
  /** Dari yang paling penting. */
  places: readonly Place[];
  game: CityGame;
  selected: Goal | null;
  /** Garis yang ditampilkan: calon rute, atau rute yang sedang diikuti. */
  route: ArrayLike<number> | null;
}

/** Menggambar peta dan mengembalikan ikon yang terlihat, untuk dicocokkan dengan ketukan. */
export function drawMap(canvas: HTMLCanvasElement, view: MapView, picture: MapPicture): DrawnSpot[] {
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
  const { selected } = picture;
  const reserved = selected && selectedBox(pen, selected, toScreen(selected));
  pen.font = fontOf(LABEL_PX.spot);
  const widthOf = (name: string) => pen.measureText(name).width;
  const layout = new SpotLayout(reserved, picture.places, scale, { width, height }, toScreen, widthOf);
  drawRoadNames(pen, picture.labels, scale, toScreen, layout, { width, height });
  drawSpots(pen, layout.spots);
  if (selected) drawSelected(pen, selected, toScreen);
  const player = picture.game.drive.session.visual;
  drawPlayer(pen, ...toScreen(player), Math.PI / 2 - player.yaw, 11);
  return layout.spots;
}

type ToScreen = (at: { x: number; y: number }) => readonly [number, number];

function drawRoadNames(
  pen: CanvasRenderingContext2D,
  labels: readonly RoadLabel[],
  scale: number,
  toScreen: ToScreen,
  layout: SpotLayout,
  { width, height }: { width: number; height: number },
): void {
  const taken: Array<{ text: string; x: number; y: number }> = [];
  for (const { text, rank, tilt, ...at } of labels) {
    if (scale < ROAD_NAMES_FROM_SCALE[rank]) continue;
    const [x, y] = toScreen(at);
    if (x < -40 || y < -40 || x > width + 40 || y > height + 40) continue;
    const isRepeated = taken.some((other) => {
      const gap = other.text === text ? ROAD_LABEL_GAP_PX.sameRoad : ROAD_LABEL_GAP_PX.others;
      return Math.hypot(other.x - x, other.y - y) < gap;
    });
    if (isRepeated) continue;
    const half = text.length * LABEL_PX.road * 0.26;
    const [c, s] = [Math.abs(Math.cos(tilt)), Math.abs(Math.sin(tilt))];
    if (!layout.claim({ x, y, w: half * c + 6 * s, h: half * s + 6 * c })) continue;
    taken.push({ text, x, y });
    pen.save();
    pen.translate(x, y);
    pen.rotate(tilt);
    drawLabel(pen, text, 0, 0, LABEL_PX.road, 500);
    pen.restore();
  }
}

function drawSpots(pen: CanvasRenderingContext2D, spots: readonly DrawnSpot[]): void {
  for (const { place, x, y, hasName } of spots) {
    drawSpot(pen, place, x, y, SPOT_RADIUS_PX);
    if (hasName) drawLabel(pen, place.short, x, y + NAME_BELOW_PX, LABEL_PX.spot);
  }
}

function selectedBox(pen: CanvasRenderingContext2D, { name }: Goal, [x, y]: readonly [number, number]) {
  pen.font = fontOf(LABEL_PX.selected, 750);
  return { x, y: y - SELECTED_ABOVE_PX, w: pen.measureText(name).width / 2 + 4, h: 11 };
}

/** Titik merah di pintunya, dan nama di atas ikonnya. */
function drawSelected(pen: CanvasRenderingContext2D, goal: Goal, toScreen: ToScreen): void {
  const [x, y] = toScreen(goal);
  drawGoal(pen, ...toScreen({ x: goal.doorX, y: goal.doorY }), 8);
  if (goal.kind !== 'street') drawSpot(pen, goal, x, y, SPOT_RADIUS_PX + 3);
  drawLabel(pen, goal.name, x, y - SELECTED_ABOVE_PX, LABEL_PX.selected, 750);
}
