import { trace } from './cityDrawing';
import { ICON_BOX, type Marked, pathOf, toneOf } from './placeIcons';

type Pen = CanvasRenderingContext2D;

const INK = '#1b2229';
const WHITE = '#ffffff';
const ROUTE = '#1f5fbf';
const STOP = '#c8372d';
/** Lebar gambar ikon terhadap jari-jari lingkarannya. */
const GLYPH_SHARE = 1.25;
/** Lebar gambar jadi terhadap jari-jarinya, termasuk tepi putihnya. */
const STAMP_SHARE = 2.4;
const stamps = new Map<string, HTMLCanvasElement>();

/** `metre` adalah lebar satu piksel layar dalam satuan kanvas. */
export function drawRoute(pen: Pen, points: ArrayLike<number>, metre: number): void {
  if (points.length < 4) return;
  pen.lineCap = 'round';
  pen.lineJoin = 'round';
  pen.beginPath();
  trace(pen, points);
  pen.strokeStyle = WHITE;
  pen.lineWidth = 8 * metre;
  pen.stroke();
  pen.strokeStyle = ROUTE;
  pen.lineWidth = 5 * metre;
  pen.stroke();
}

/** Panah pemain. `turn` nol menghadap ke atas layar, positif searah jarum jam. */
export function drawPlayer(pen: Pen, x: number, y: number, turn: number, size: number): void {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  pen.beginPath();
  pen.moveTo(0, -size);
  pen.lineTo(size * 0.72, size * 0.8);
  pen.lineTo(0, size * 0.4);
  pen.lineTo(-size * 0.72, size * 0.8);
  pen.closePath();
  pen.fillStyle = INK;
  pen.strokeStyle = WHITE;
  pen.lineWidth = size * 0.45;
  pen.stroke();
  pen.fill();
  pen.restore();
}

function disc(pen: Pen, x: number, y: number, radius: number, fill: string): void {
  pen.beginPath();
  pen.arc(x, y, radius, 0, Math.PI * 2);
  pen.fillStyle = fill;
  pen.strokeStyle = WHITE;
  pen.lineWidth = radius * 0.3;
  pen.stroke();
  pen.fill();
}

export const drawGoal = (pen: Pen, x: number, y: number, radius: number) => disc(pen, x, y, radius, STOP);

/** Ikon digambar sekali per ukuran, lalu disalin. Peta kecil memakainya tiap frame. */
function stampOf(place: Marked, radius: number): HTMLCanvasElement {
  const { fill, glyph } = toneOf(place);
  const key = `${place.kind}${fill}${radius}`;
  const known = stamps.get(key);
  if (known) return known;
  const stamp = document.createElement('canvas');
  stamp.width = Math.ceil(radius * STAMP_SHARE);
  stamp.height = stamp.width;
  const pen = stamp.getContext('2d')!;
  const middle = stamp.width / 2;
  disc(pen, middle, middle, radius, fill);
  const scale = (radius * GLYPH_SHARE) / ICON_BOX;
  pen.translate(middle - (ICON_BOX / 2) * scale, middle - (ICON_BOX / 2) * scale);
  pen.scale(scale, scale);
  pen.fillStyle = glyph;
  pen.fill(new Path2D(pathOf(place)));
  stamps.set(key, stamp);
  return stamp;
}

export function drawSpot(pen: Pen, place: Marked, x: number, y: number, radius: number): void {
  const pixels = pen.getTransform().a;
  const stamp = stampOf(place, Math.round(radius * pixels));
  const size = stamp.width / pixels;
  pen.drawImage(stamp, x - size / 2, y - size / 2, size, size);
}

export const fontOf = (size: number, weight = 650) => `${weight} ${size}px "Overpass Variable", sans-serif`;

export function drawLabel(pen: Pen, text: string, x: number, y: number, size: number, weight = 650): void {
  pen.font = fontOf(size, weight);
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.lineJoin = 'round';
  pen.strokeStyle = '#f4f7f6';
  pen.lineWidth = size * 0.3;
  pen.strokeText(text, x, y);
  pen.fillStyle = INK;
  pen.fillText(text, x, y);
}
