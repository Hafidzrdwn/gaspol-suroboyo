import type { Spot } from '../../game/cityGame';
import { trace } from './cityDrawing';

type Pen = CanvasRenderingContext2D;

const INK = '#1b2229';
const WHITE = '#ffffff';
const ROUTE = '#1f5fbf';
const STOP = '#c8372d';
const SPOT_STYLE: Record<Spot['kind'], { fill: string; text: string; letter: string }> = {
  landmark: { fill: '#0a6847', text: WHITE, letter: '' },
  fuel: { fill: '#ffc233', text: INK, letter: 'S' },
  repair: { fill: INK, text: WHITE, letter: 'B' },
};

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
  pen.lineWidth = radius * 0.4;
  pen.stroke();
  pen.fill();
}

export const drawGoal = (pen: Pen, x: number, y: number, radius: number) => disc(pen, x, y, radius, STOP);

export function drawSpot(pen: Pen, { kind }: Pick<Spot, 'kind'>, x: number, y: number, radius: number): void {
  const { fill, text, letter } = SPOT_STYLE[kind];
  disc(pen, x, y, radius, fill);
  if (!letter) return;
  pen.fillStyle = text;
  pen.font = `700 ${radius * 1.3}px "Overpass Variable", sans-serif`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(letter, x, y + radius * 0.12);
}

export function drawLabel(pen: Pen, text: string, x: number, y: number, size: number, weight = 650): void {
  pen.font = `${weight} ${size}px "Overpass Variable", sans-serif`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.lineJoin = 'round';
  pen.strokeStyle = '#f4f7f6';
  pen.lineWidth = size * 0.3;
  pen.strokeText(text, x, y);
  pen.fillStyle = INK;
  pen.fillText(text, x, y);
}
