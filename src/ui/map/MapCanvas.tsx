import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { CityGame } from '../../game/cityGame';
import type { Goal } from '../../world/placeSearch';
import type { CityDrawing } from './cityDrawing';
import { createRoadLabels, drawMap } from './drawMap';
import styles from './MapCanvas.module.css';
import { listenToMap } from './mapGestures';
import { MapView } from './mapView';
import { importanceOf } from './nearby';
import { type DrawnSpot, spotAt } from './spotLayout';

interface CanvasProps {
  game: CityGame;
  drawing: CityDrawing;
  selected: Goal | null;
  route: ArrayLike<number> | null;
  onSelect(goal: Goal): void;
}

/** Nama jalan dan tempat, dari yang paling penting. */
function useNames(game: CityGame) {
  return useMemo(() => {
    const places = [...game.places].sort((a, b) => importanceOf(a) - importanceOf(b));
    return { labels: createRoadLabels(game.city.map), places };
  }, [game]);
}

/** Kanvas digambar ulang hanya saat ada yang berubah. */
export function MapCanvas({ game, drawing, selected, route, onSelect }: CanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<MapView | null>(null);
  const redraw = useRef(() => {});
  const drawn = useRef<DrawnSpot[]>([]);
  const names = useNames(game);
  useEffect(() => {
    const surface = canvas.current!;
    let request = 0;
    const queue = () => {
      cancelAnimationFrame(request);
      request = requestAnimationFrame(() => redraw.current());
    };
    const created = new MapView(drawing.bounds, queue);
    const stopListening = listenToMap(surface, created, (right, below) => {
      const { clientWidth, clientHeight } = surface;
      const place = spotAt(drawn.current, clientWidth / 2 + right, clientHeight / 2 + below);
      if (place) onSelect(place);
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
      drawn.current = drawMap(canvas.current, view.current, { ...names, drawing, game, selected, route });
  };
  useEffect(() => {
    const { clientWidth, clientHeight } = canvas.current!;
    if (selected) view.current?.fit(route ?? [selected.x, selected.y], clientWidth, clientHeight);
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
