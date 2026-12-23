import type { MapView } from './mapView';

const KEY_PAN_PX = 60;
const KEY_ZOOM = 1.25;
const WHEEL_ZOOM_PER_PX = 0.0015;
const TAP_PX = 8;

const KEY_ACTIONS: Record<string, (view: MapView) => void> = {
  ArrowLeft: (view) => view.pan(KEY_PAN_PX, 0),
  ArrowRight: (view) => view.pan(-KEY_PAN_PX, 0),
  ArrowUp: (view) => view.pan(0, KEY_PAN_PX),
  ArrowDown: (view) => view.pan(0, -KEY_PAN_PX),
  '+': (view) => view.zoom(KEY_ZOOM),
  '=': (view) => view.zoom(KEY_ZOOM),
  '-': (view) => view.zoom(1 / KEY_ZOOM),
};

interface Finger {
  x: number;
  y: number;
}

function pinchOf(fingers: Iterable<Finger>): { x: number; y: number; gap: number } | null {
  const [a, b] = fingers;
  return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(a.x - b.x, a.y - b.y) } : null;
}

type FromCenter = (x: number, y: number) => readonly [right: number, below: number];

function followPointers(
  canvas: HTMLCanvasElement,
  view: MapView,
  fromCenter: FromCenter,
  onTap: (right: number, below: number) => void,
) {
  const fingers = new Map<number, Finger>();
  let travelled = 0;
  return {
    down({ pointerId, clientX, clientY }: PointerEvent) {
      canvas.setPointerCapture(pointerId);
      if (fingers.size === 0) travelled = 0;
      fingers.set(pointerId, { x: clientX, y: clientY });
    },
    move({ pointerId, clientX, clientY }: PointerEvent) {
      const finger = fingers.get(pointerId);
      if (!finger) return;
      const [right, below] = [clientX - finger.x, clientY - finger.y];
      travelled += Math.hypot(right, below);
      const before = pinchOf(fingers.values());
      Object.assign(finger, { x: clientX, y: clientY });
      const after = pinchOf(fingers.values());
      if (!before || !after) {
        view.pan(right, below);
        return;
      }
      view.pan(after.x - before.x, after.y - before.y);
      view.zoom(after.gap / Math.max(1, before.gap), ...fromCenter(after.x, after.y));
    },
    end({ pointerId, clientX, clientY, type }: PointerEvent) {
      const isTap = fingers.delete(pointerId) && fingers.size === 0 && travelled < TAP_PX;
      if (isTap && type === 'pointerup') onTap(...fromCenter(clientX, clientY));
    },
  };
}

/** Geser satu jari, cubit dua jari, roda mouse, dan tombol panah. Mengembalikan pelepasnya. */
export function listenToMap(
  canvas: HTMLCanvasElement,
  view: MapView,
  onTap: (right: number, below: number) => void,
): () => void {
  const stopping = new AbortController();
  const { signal } = stopping;
  const fromCenter: FromCenter = (x, y) => {
    const box = canvas.getBoundingClientRect();
    return [x - box.left - box.width / 2, y - box.top - box.height / 2];
  };
  const { down, move, end } = followPointers(canvas, view, fromCenter, onTap);
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    view.zoom(Math.exp(-event.deltaY * WHEEL_ZOOM_PER_PX), ...fromCenter(event.clientX, event.clientY));
  };
  const onKey = (event: KeyboardEvent) => {
    const act = KEY_ACTIONS[event.key];
    if (!act) return;
    event.preventDefault();
    act(view);
  };
  canvas.addEventListener('pointerdown', down, { signal });
  canvas.addEventListener('pointermove', move, { signal });
  canvas.addEventListener('pointerup', end, { signal });
  canvas.addEventListener('pointercancel', end, { signal });
  canvas.addEventListener('wheel', onWheel, { signal, passive: false });
  canvas.addEventListener('keydown', onKey, { signal });
  return () => stopping.abort();
}
