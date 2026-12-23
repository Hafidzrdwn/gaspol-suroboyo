import type { GUI } from 'lil-gui';
import type { City } from '../game/city';
import type { Drive } from '../game/drive';

const REFRESH_MS = 250;

/** Angka yang berjalan, plus chunk dan nama jalan kalau sedang di kota. */
export function addStats(gui: GUI, drive: Drive, city: City | null): () => void {
  const stats = { fps: 0, 'ms/frame': 0, 'ms terlama': 0, 'draw call': 0, segitiga: 0, 'sim ms/langkah': 0 };
  const place = { chunk: 0, jalan: '', x: 0, y: 0, 'tumbukan m/s': 0 };
  const folder = gui.addFolder('Statistik');
  for (const key of Object.keys(stats) as Array<keyof typeof stats>)
    folder.add(stats, key).listen().disable();
  for (const key of Object.keys(place) as Array<keyof typeof place>)
    folder.add(place, key).listen().disable();
  folder.add({ reset: () => (place['tumbukan m/s'] = 0) }, 'reset').name('Nolkan tumbukan');
  let frames = 0;
  let last = performance.now();
  let previous = last;
  let slowest = 0;
  let request = 0;
  const show = (elapsed: number) => {
    const { render } = drive.view.renderer.info;
    const { x, y } = drive.session.state;
    stats.fps = Math.round((frames * 1000) / elapsed);
    stats['ms/frame'] = Number((elapsed / frames).toFixed(1));
    stats['ms terlama'] = Number(slowest.toFixed(1));
    stats['draw call'] = render.calls;
    stats.segitiga = render.triangles;
    stats['sim ms/langkah'] = Number(drive.stepMs.toFixed(3));
    place.x = Number(x.toFixed(1));
    place.y = Number(y.toFixed(1));
    place.chunk = city?.streamer.shownCount ?? 0;
    place.jalan = city?.map.roads.nearest(x, y)?.road.name ?? '';
  };
  const count = (now: number) => {
    request = requestAnimationFrame(count);
    frames++;
    slowest = Math.max(slowest, now - previous);
    previous = now;
    // Bensin dijaga penuh supaya penyetelan tidak terputus.
    drive.session.state.energy = 1;
    place['tumbukan m/s'] = Number(Math.max(place['tumbukan m/s'], drive.session.impact.speed).toFixed(1));
    if (now - last < REFRESH_MS) return;
    show(now - last);
    [frames, last, slowest] = [0, now, 0];
  };
  request = requestAnimationFrame(count);
  return () => cancelAnimationFrame(request);
}
