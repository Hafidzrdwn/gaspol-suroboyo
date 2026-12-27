import type { PlaceNames } from '../platform/saveSchema';
import { readEye, type ScreenPoint, toScreenPoint } from '../render/camera/screenPoint';
import type { View } from '../render/renderer';
import { clamp } from '../sim/math';
import { isRoofVisible, type Place, type RoofGrid, roofAt } from '../world/places';

export const MAX_LABELS = 3;
const RANGE_M = { near: 40, far: 150 } as const;
const FADE_M = { near: 12, far: 15 } as const;
const FADE_PER_S = 5;
const CHOOSE_EVERY_S = 0.25;
/** Taman, lapangan, dan landmark yang belum punya gedung. */
const OPEN_TOP_M = 5;
const WALL_STEP_M = 2;
/** Dari sudut terdekat ke tengah gedung, supaya garis labelnya menempel di gedung, bukan di udara. */
const ROOF_INSET_M = 7;
/** Dinding di sekitar titiknya sendiri tidak dihitung sebagai penghalang. */
const SPARE_M = 6;
/** Bagian layar yang boleh ditempati label. Di atasnya ada papan jalan. */
const EDGES = { top: 0.16, topPx: 96, side: 0.05 } as const;
const LETTER_PX = 7;
const GAP_PX = { across: 16, down: 34 } as const;
/** Yang sudah tampil didahulukan, supaya nama tidak bergantian. */
const STAY_BONUS = 0.5;
/** Hitungan pemeriksaan: muncul setelah beberapa kali terlihat, hilang setelah beberapa kali terhalang. */
const SIGHT = { shown: 2, most: 5 } as const;

/** Titik bebas di depan gedung yang menghadap jalannya, dan tempat labelnya di atap. */
interface Front {
  place: Place;
  x: number;
  y: number;
  roofX: number;
  roofY: number;
  topM: number;
  sight: number;
}

export interface PlaceLabel extends ScreenPoint {
  front: Front | null;
  opacity: number;
  isLeaving: boolean;
}

interface Candidate {
  front: Front;
  right: number;
  below: number;
  weight: number;
  away: number;
}

type Camera = View['camera'];

const eye = { x: 0, y: 0, z: 0 };
const roof = { x: 0, y: 0, z: 0 };
const pinned: ScreenPoint = { right: 0, below: 0, depth: 0 };

function frontOf(place: Place, roofs: readonly RoofGrid[]): Front {
  const { outline, doorX, doorY } = place;
  let { x, y } = place;
  const toDoor = () => Math.hypot(doorX - x, doorY - y);
  let nearest = Number.POSITIVE_INFINITY;
  for (let i = 0; outline && i < outline.length; i += 2) {
    const away = Math.hypot(outline[i]! - doorX, outline[i + 1]! - doorY);
    if (away < nearest) [nearest, x, y] = [away, outline[i]!, outline[i + 1]!];
  }
  const inset = Math.min(1, ROOF_INSET_M / (Math.hypot(place.x - x, place.y - y) || 1));
  const [roofX, roofY] = [x + (place.x - x) * inset, y + (place.y - y) * inset];
  while (roofAt(roofs, x, y) > 0 && toDoor() > WALL_STEP_M) {
    const share = WALL_STEP_M / toDoor();
    x += (doorX - x) * share;
    y += (doorY - y) * share;
  }
  return { place, x, y, roofX, roofY, topM: place.topM || OPEN_TOP_M, sight: 0 };
}

/** Di atap, atau di dinding kalau atapnya di luar layar. Mengembalikan tinggi titiknya. */
function pin({ roofX: x, roofY: y, topM }: Front, camera: Camera, highest: number): number {
  toScreenPoint(camera, x, y, topM, pinned);
  const top = pinned.below;
  if (pinned.depth <= 0 || top >= highest) return topM;
  toScreenPoint(camera, x, y, 0, pinned);
  const height = topM * clamp((pinned.below - highest) / (pinned.below - top), 0, 1);
  toScreenPoint(camera, x, y, height, pinned);
  return height;
}

/** Nama tempat penting di depan pemain. Paling banyak tiga, tidak bertumpuk. */
export class PlaceLabels {
  readonly shown: PlaceLabel[] = Array.from({ length: MAX_LABELS }, () => ({
    front: null,
    right: 0,
    below: 0,
    depth: 0,
    opacity: 0,
    isLeaving: false,
  }));
  private readonly fronts: Front[];
  private readonly roofs: readonly RoofGrid[];
  private readonly size = { width: 1, height: 1 };
  private waitedS = CHOOSE_EVERY_S;

  constructor(places: readonly Place[], roofs: readonly RoofGrid[]) {
    this.roofs = roofs;
    this.fronts = places.map((place) => frontOf(place, roofs));
  }

  update(
    camera: Camera,
    screen: { clientWidth: number; clientHeight: number },
    names: PlaceNames,
    dt: number,
  ): void {
    readEye(camera, eye);
    this.waitedS += dt;
    if (this.waitedS >= CHOOSE_EVERY_S) {
      this.waitedS = 0;
      Object.assign(this.size, { width: screen.clientWidth, height: screen.clientHeight });
      this.show(this.choose(camera, names === 'all' ? 3 : 2));
    }
    for (const label of this.shown) this.follow(label, camera, dt);
  }

  private get highest(): number {
    return Math.max(EDGES.top, EDGES.topPx / this.size.height);
  }

  private choose(camera: Camera, lowestRank: number): Front[] {
    const candidates: Candidate[] = [];
    for (const front of this.fronts) {
      const { place } = front;
      const away = Math.hypot(front.x - eye.x, front.y - eye.y);
      const isNear = place.rank <= lowestRank && away > RANGE_M.near && away < RANGE_M.far;
      const step = isNear && this.isSeen(front, camera) ? 1 : -1;
      front.sight = isNear ? clamp(front.sight + step, 0, SIGHT.most) : 0;
      const isShown = this.shown.some((label) => label.front === front && !label.isLeaving);
      if (front.sight < (isShown ? 1 : SIGHT.shown)) continue;
      pin(front, camera, this.highest);
      const { right, below } = pinned;
      candidates.push({ front, right, below, away, weight: place.rank - (isShown ? STAY_BONUS : 0) });
    }
    candidates.sort((a, b) => a.weight - b.weight || a.away - b.away);
    const chosen: Candidate[] = [];
    for (const candidate of candidates)
      if (chosen.length < MAX_LABELS && !chosen.some((other) => this.isCrowded(candidate, other)))
        chosen.push(candidate);
    return chosen.map(({ front }) => front);
  }

  private isSeen(front: Front, camera: Camera): boolean {
    Object.assign(roof, { x: front.x, y: front.y, z: pin(front, camera, this.highest) });
    const { depth, right, below } = pinned;
    const isOnScreen = depth > 0 && right > EDGES.side && right < 1 - EDGES.side && below < 1;
    return isOnScreen && isRoofVisible(this.roofs, eye, roof, SPARE_M);
  }

  private isCrowded(a: Candidate, b: Candidate): boolean {
    const letters = (a.front.place.short.length + b.front.place.short.length) / 2;
    const across = Math.abs(a.right - b.right) * this.size.width;
    const down = Math.abs(a.below - b.below) * this.size.height;
    return across < letters * LETTER_PX + GAP_PX.across && down < GAP_PX.down;
  }

  private show(chosen: readonly Front[]): void {
    for (const label of this.shown) label.isLeaving = !label.front || !chosen.includes(label.front);
    for (const front of chosen) {
      if (this.shown.some((label) => label.front === front)) continue;
      const free = this.shown.find((label) => !label.front);
      if (free) Object.assign(free, { front, opacity: 0, isLeaving: false });
    }
  }

  private follow(label: PlaceLabel, camera: Camera, dt: number): void {
    const { front } = label;
    if (!front) return;
    pin(front, camera, this.highest);
    Object.assign(label, pinned);
    const away = Math.hypot(front.x - eye.x, front.y - eye.y);
    const near = clamp((away - RANGE_M.near) / FADE_M.near, 0, 1);
    const wanted = label.isLeaving ? 0 : near * clamp((RANGE_M.far - away) / FADE_M.far, 0, 1);
    const step = FADE_PER_S * dt;
    label.opacity = label.depth <= 0 ? 0 : label.opacity + clamp(wanted - label.opacity, -step, step);
    if (label.isLeaving && label.opacity === 0) label.front = null;
  }
}
