import type { Cell } from '../../world/signArt';

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Gaya huruf papan. Nama fontnya dicoba berurutan karena tiap perangkat punya koleksi berbeda. */
const FACES: Record<string, { font: string; slant: number }> = {
  heavy: { font: '900 {}px "Arial Black", "Roboto Black", "Helvetica Neue", Arial, sans-serif', slant: 0 },
  poster: {
    font: '{}px Impact, "Haettenschweiler", "Arial Narrow", sans-serif-condensed, sans-serif',
    slant: 0,
  },
  brush: { font: 'bold {}px "Comic Sans MS", "Chalkboard SE", casual, sans-serif', slant: -0.05 },
  serif: { font: 'bold {}px Georgia, "Times New Roman", "Noto Serif", serif', slant: 0 },
  script: {
    font: 'bold italic {}px "Brush Script MT", "Snell Roundhand", "Segoe Script", cursive',
    slant: 0,
  },
  thin: { font: '500 {}px "Trebuchet MS", "Century Gothic", Futura, Roboto, sans-serif', slant: 0 },
};

interface Line {
  x: number;
  y: number;
  maxW: number;
  size: number;
  color: string;
  face?: string;
  outline?: string;
}

/** Satu baris di tengah `x`, mengecil kalau tidak muat. */
export function write(
  ctx: Ctx,
  text: string,
  { x, y, maxW, size, color, face = 'heavy', outline }: Line,
): void {
  const { font, slant } = FACES[face] ?? FACES.heavy!;
  ctx.font = font.replace('{}', String(size));
  const fitted = Math.min(size, (size * maxW) / ctx.measureText(text).width);
  ctx.font = font.replace('{}', fitted.toFixed(1));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(slant);
  if (outline) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = fitted * 0.2;
    ctx.strokeStyle = outline;
    ctx.strokeText(text, 0, 0);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

export function fill(ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

export interface Notice {
  title: string;
  line: string;
  board: string;
  ink: string;
}

/** Cara papan toko dihias. Dipilih bergantian supaya deretan ruko tidak seragam. */
const TRIMS: ReadonlyArray<(ctx: Ctx, cell: Cell, notice: Notice) => void> = [
  () => {},
  (ctx, { x, y, w, h }, { ink }) => {
    ctx.strokeStyle = ink;
    ctx.lineWidth = h * 0.05;
    ctx.strokeRect(x + h * 0.07, y + h * 0.07, w - h * 0.14, h - h * 0.14);
  },
  (ctx, { x, y, w, h }, { ink }) => {
    fill(ctx, ink, x, y, w, h * 0.07);
    fill(ctx, ink, x, y + h * 0.93, w, h * 0.07);
  },
  (ctx, { x, y, w, h }, { ink }) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + h * 0.36, y);
    ctx.lineTo(x, y + h);
    ctx.moveTo(x + w, y + h);
    ctx.lineTo(x + w - h * 0.36, y + h);
    ctx.lineTo(x + w, y);
    ctx.fillStyle = ink;
    ctx.fill();
  },
];

export function paintShop(ctx: Ctx, cell: Cell, notice: Notice, face: string, n: number): void {
  const { x, y, w, h } = cell;
  const { title, line, board, ink } = notice;
  fill(ctx, board, x, y, w, h);
  const trim = n % TRIMS.length;
  TRIMS[trim]!(ctx, cell, notice);
  // Sudut berwarna butuh ruang di kiri dan kanan tulisan.
  const room = trim === 3 ? 0.76 : 0.88;
  const hasBand = trim !== 3 && n % 3 === 0;
  if (hasBand) fill(ctx, ink, x, y + h * 0.68, w, h * 0.32);
  const middle = x + w / 2;
  write(ctx, title, { x: middle, y: y + h * 0.38, maxW: w * room, size: h * 0.52, color: ink, face });
  write(ctx, line, {
    x: middle,
    y: y + h * (hasBand ? 0.84 : 0.77),
    maxW: w * 0.76,
    size: h * 0.21,
    color: hasBand ? board : ink,
    face: 'thin',
  });
}

export function paintBanner(ctx: Ctx, { x, y, w, h }: Cell, { title, line, board, ink }: Notice): void {
  fill(ctx, board, x, y, w, h);
  fill(ctx, ink, x, y + h * 0.92, w, h * 0.08);
  write(ctx, title, {
    x: x + w / 2,
    y: y + h * 0.36,
    maxW: w * 0.92,
    size: h * 0.5,
    color: ink,
    face: 'poster',
  });
  write(ctx, line, { x: x + w / 2, y: y + h * 0.74, maxW: w * 0.86, size: h * 0.24, color: ink });
}

/** Poster tempelan: judul besar, foto pudar, dan nomor yang sengaja tidak terbaca. */
export function paintPoster(ctx: Ctx, { x, y, w, h }: Cell, { title, line, board, ink }: Notice): void {
  fill(ctx, board, x, y, w, h);
  title.split(' ').forEach((word, i) => {
    write(ctx, word, {
      x: x + w / 2,
      y: y + h * (0.17 + 0.2 * i),
      maxW: w * 0.86,
      size: h * 0.2,
      color: ink,
      face: 'poster',
    });
  });
  ctx.globalAlpha = 0.35;
  fill(ctx, ink, x + w * 0.12, y + h * 0.5, w * 0.76, h * 0.2);
  ctx.globalAlpha = 1;
  write(ctx, line, { x: x + w / 2, y: y + h * 0.78, maxW: w * 0.84, size: h * 0.09, color: ink });
  for (let i = 0; i < 9; i++) fill(ctx, ink, x + w * (0.14 + i * 0.082), y + h * 0.87, w * 0.045, h * 0.05);
}
