import { useEffect, useRef } from 'preact/hooks';
import type { CityGame } from '../../game/cityGame';
import { releaseThen } from '../releaseThen';
import type { CityDrawing } from './cityDrawing';
import { drawMiniMap, drawSheet, nearbyOf } from './drawMiniMap';
import styles from './MiniMap.module.css';

/** Pilihan ikon tidak perlu dihitung tiap frame, hanya letaknya. */
const PICK_EVERY_MS = 250;

export function MiniMap({ game, drawing, onOpen }: { game: CityGame; drawing: CityDrawing; onOpen(): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const { bounds } = drawing;
    const sheet = drawSheet(drawing);
    const pick = (width: number) => nearbyOf(game.places, game.drive.session.visual, width);
    let nearby = pick(canvas.current!.clientWidth);
    let pickedMs = performance.now();
    let request = 0;
    const frame = (nowMs: number) => {
      request = requestAnimationFrame(frame);
      if (!canvas.current || game.drive.phase !== 'drive') return;
      if (nowMs - pickedMs > PICK_EVERY_MS) [nearby, pickedMs] = [pick(canvas.current.clientWidth), nowMs];
      drawMiniMap(canvas.current, { sheet, bounds, game, nearby });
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
