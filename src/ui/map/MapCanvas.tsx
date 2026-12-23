import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { CityGame, Spot } from '../../game/cityGame';
import type { CityDrawing } from './cityDrawing';
import { createRoadLabels, drawMap, spotAt } from './drawMap';
import styles from './MapCanvas.module.css';
import { listenToMap } from './mapGestures';
import { MapView } from './mapView';

interface CanvasProps {
  game: CityGame;
  drawing: CityDrawing;
  selected: Spot | null;
  route: ArrayLike<number> | null;
  onSelect(spot: Spot): void;
}

/** Kanvas digambar ulang hanya saat ada yang berubah. */
export function MapCanvas({ game, drawing, selected, route, onSelect }: CanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<MapView | null>(null);
  const redraw = useRef(() => {});
  const labels = useMemo(() => createRoadLabels(game.city.map), [game]);
  useEffect(() => {
    const surface = canvas.current!;
    let request = 0;
    const queue = () => {
      cancelAnimationFrame(request);
      request = requestAnimationFrame(() => redraw.current());
    };
    const created = new MapView(drawing.bounds, queue);
    const stopListening = listenToMap(surface, created, (right, below) => {
      const spot = spotAt(game.spots, created, right, below);
      if (spot) onSelect(spot);
    });
    const { x, y } = game.drive.session.visual;
    Object.assign(created, { x, y });
    view.current = created;
    const observer = new ResizeObserver(queue);
    observer.observe(surface);
    return () => {
      cancelAnimationFrame(request);
      observer.disconnect();
      stopListening();
    };
  }, []);
  redraw.current = () => {
    if (canvas.current && view.current)
      drawMap(canvas.current, view.current, { drawing, labels, game, selected, route });
  };
  useEffect(() => {
    const { clientWidth, clientHeight } = canvas.current!;
    if (route && selected) view.current?.fit(route, clientWidth, clientHeight);
    else redraw.current();
  }, [route, selected]);
  return (
    <canvas
      ref={canvas}
      class={styles.canvas}
      tabIndex={0}
      aria-label="Peta kota. Panah untuk menggeser, plus dan minus untuk memperbesar."
    />
  );
}
