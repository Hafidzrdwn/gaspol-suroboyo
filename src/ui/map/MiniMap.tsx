import { useEffect, useRef } from 'preact/hooks';
import type { CityGame } from '../../game/cityGame';
import { destination } from '../../game/guide';
import { isEnergyLow } from '../../sim/energy';
import { releaseThen } from '../releaseThen';
import { type CityDrawing, clearPaper } from './cityDrawing';
import styles from './MiniMap.module.css';
import { drawGoal, drawPlayer, drawRoute, drawSpot } from './marks';

const SHEET_PX_PER_M = 0.75;
const VIEW_RADIUS_M = 150;
/** Pemain sedikit di bawah tengah, supaya jalan di depan lebih banyak terlihat. */
const PLAYER_DOWN = 0.2;
const RIM = 0.86;
const SPOT_SIZE = 0.06;

/** Seluruh kota digambar sekali. Setelah itu lembarnya tinggal digeser dan diputar. */
function drawSheet({ bounds, paint }: CityDrawing): HTMLCanvasElement {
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

function draw(
  canvas: HTMLCanvasElement,
  sheet: HTMLCanvasElement,
  bounds: CityDrawing['bounds'],
  game: CityGame,
) {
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
  if (game.guide.route) drawRoute(pen, game.guide.route.points, size / canvas.clientWidth / scale);
  pen.setTransform(1, 0, 0, 1, 0, 0);
  /** Letak di layar. Yang di luar lingkaran ditahan di tepinya. */
  const place = (at: { x: number; y: number }) => {
    const [dx, dy] = [at.x - x, at.y - y];
    const [right, below] = [dx * c - dy * s, down - dx * s - dy * c];
    const fit = Math.min(1, (half * RIM) / Math.hypot(right, below));
    return { right: half + right * fit, below: half + below * fit, isInside: fit === 1 };
  };
  const { help, city, drive } = game;
  const station = isEnergyLow(drive.session.state) ? help.nearest('fuel', drive.session.visual) : null;
  for (const site of city.sites) {
    const { right, below, isInside } = place(site);
    if (isInside || site === station) drawSpot(pen, site, right, below, size * SPOT_SIZE);
  }
  const goal = destination.value;
  if (goal) {
    const { right, below } = place(goal);
    drawGoal(pen, right, below, size * 0.045);
  }
  drawPlayer(pen, half, half + down, 0, size * 0.07);
}

export function MiniMap({ game, drawing, onOpen }: { game: CityGame; drawing: CityDrawing; onOpen(): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const sheet = drawSheet(drawing);
    let request = 0;
    const frame = () => {
      request = requestAnimationFrame(frame);
      if (canvas.current && game.drive.phase === 'drive') draw(canvas.current, sheet, drawing.bounds, game);
    };
    request = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(request);
  }, [game, drawing]);
  return (
    <button type="button" class={styles.miniMap} aria-label="Buka peta" onClick={releaseThen(onOpen)}>
      <canvas ref={canvas} />
    </button>
  );
}
