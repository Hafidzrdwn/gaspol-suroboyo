import type { BoardPart, Cell } from '../../world/signArt';
import { type Ctx, fill, type Notice, write } from './lettering';

const BOARD_GREEN = '#0d6b46';
const BOARD_WHITE = '#f4f7f2';

const TURN_RAD: Record<Exclude<BoardPart, 'guideBoard'>, number> = {
  straight: 0,
  left: -Math.PI / 2,
  right: Math.PI / 2,
};

export function paintBoardPart(ctx: Ctx, { x, y, w, h }: Cell, part: BoardPart): void {
  fill(ctx, BOARD_GREEN, x, y, w, h);
  if (part === 'guideBoard') {
    ctx.strokeStyle = BOARD_WHITE;
    ctx.lineWidth = w * 0.02;
    ctx.strokeRect(x + w * 0.03, y + h * 0.03, w * 0.94, h * 0.94);
    return;
  }
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(TURN_RAD[part]);
  ctx.scale(w / 100, h / 100);
  ctx.beginPath();
  for (const [px, py] of [
    [0, -40],
    [30, -6],
    [10, -6],
    [10, 40],
    [-10, 40],
    [-10, -6],
    [-30, -6],
  ] as const)
    ctx.lineTo(px, py);
  ctx.fillStyle = BOARD_WHITE;
  ctx.fill();
  ctx.restore();
}

export function paintStreet(ctx: Ctx, { x, y, w, h }: Cell, name: string): void {
  fill(ctx, BOARD_GREEN, x, y, w, h);
  const short = name.replace(/^Jalan /, 'Jl. ');
  write(ctx, short, {
    x: x + w / 2,
    y: y + h / 2,
    maxW: w * 0.95,
    size: h * 0.66,
    color: BOARD_WHITE,
    face: 'thin',
  });
}

/** Gambar sederhana di tengah palang iklan. Kotak kerjanya -50 sampai 50. */
const ICONS: Record<string, (ctx: Ctx, board: string) => void> = {
  cup(ctx, board) {
    ctx.fillRect(-28, -14, 46, 44);
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(20, 6, 13, -1.4, 1.4);
    ctx.stroke();
    ctx.lineWidth = 4;
    for (const x of [-18, -5, 8]) {
      ctx.beginPath();
      ctx.moveTo(x, -20);
      ctx.quadraticCurveTo(x + 8, -30, x, -40);
      ctx.stroke();
    }
    fill(ctx, board, -20, 0, 30, 6);
  },
  chili(ctx) {
    ctx.beginPath();
    ctx.moveTo(-34, 30);
    ctx.quadraticCurveTo(22, 34, 26, -22);
    ctx.quadraticCurveTo(12, -34, 4, -20);
    ctx.quadraticCurveTo(0, 14, -34, 30);
    ctx.fill();
    ctx.fillStyle = '#2f8a3a';
    ctx.fillRect(12, -44, 7, 20);
  },
  glass(ctx, board) {
    ctx.beginPath();
    for (const [x, y] of [
      [-24, -30],
      [24, -30],
      [17, 40],
      [-17, 40],
    ] as const)
      ctx.lineTo(x, y);
    ctx.fill();
    ctx.fillRect(6, -48, 5, 30);
    fill(ctx, board, -12, -10, 13, 13);
    fill(ctx, board, 0, 10, 12, 12);
  },
  house(ctx, board) {
    ctx.beginPath();
    ctx.moveTo(-44, -4);
    ctx.lineTo(0, -40);
    ctx.lineTo(44, -4);
    ctx.fill();
    ctx.fillRect(-32, -4, 64, 40);
    fill(ctx, board, -8, 10, 16, 26);
    fill(ctx, board, 14, 6, 11, 11);
  },
  bolt(ctx) {
    ctx.beginPath();
    for (const [x, y] of [
      [10, -46],
      [-26, 8],
      [-4, 8],
      [-12, 46],
      [28, -12],
      [4, -12],
    ] as const)
      ctx.lineTo(x, y);
    ctx.fill();
  },
  fish(ctx, board) {
    ctx.beginPath();
    ctx.ellipse(-6, 0, 32, 18, 0, 0, 7);
    ctx.moveTo(22, 0);
    ctx.lineTo(44, -20);
    ctx.lineTo(44, 20);
    ctx.fill();
    fill(ctx, board, -26, -6, 6, 6);
  },
  helmet(ctx, board) {
    ctx.beginPath();
    ctx.arc(0, 6, 36, Math.PI, 0);
    ctx.lineTo(36, 26);
    ctx.lineTo(-20, 26);
    ctx.lineTo(-36, 10);
    ctx.fill();
    fill(ctx, board, -4, -6, 42, 16);
  },
  phone(ctx, board) {
    ctx.fillRect(-20, -42, 40, 84);
    fill(ctx, board, -15, -32, 30, 58);
  },
};

export function paintBillboard(ctx: Ctx, { x, y, w, h }: Cell, notice: Notice & { icon: string }): void {
  const { title, line, board, ink, icon } = notice;
  fill(ctx, board, x, y, w, h);
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h * 0.6, w * 0.46, 0, 7);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(x + w / 2, y + h * 0.6);
  ctx.scale(w / 140, w / 140);
  ctx.fillStyle = ctx.strokeStyle = ink;
  ICONS[icon]?.(ctx, board);
  ctx.restore();
  const words = title.split(' ');
  const half = Math.ceil(words.length / 2);
  const rows = [words.slice(0, half), words.slice(half)].filter((row) => row.length > 0);
  rows.forEach((row, i) => {
    const place = { x: x + w / 2, y: y + h * (0.13 + 0.15 * i), maxW: w * 0.88, size: h * 0.16 };
    write(ctx, row.join(' '), { ...place, color: ink, face: 'poster' });
  });
  fill(ctx, ink, x, y + h * 0.87, w, h * 0.13);
  write(ctx, line, { x: x + w / 2, y: y + h * 0.937, maxW: w * 0.92, size: h * 0.062, color: board });
}
