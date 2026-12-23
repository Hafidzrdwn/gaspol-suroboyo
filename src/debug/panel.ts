import { GUI } from 'lil-gui';
import type { Drive } from '../game/drive';
import { VEHICLES, type VehicleEntry } from '../game/vehicles';
import { defaultFeel } from '../render/camera/cameraModes';
import type { VehicleSpec } from '../sim/types';
import { addCameraControls } from './cameraPanel';
import { addSpecControls, changedNumbers } from './specTuning';

const REFRESH_MS = 250;

/** Salinan yang boleh diubah, supaya angka asli tetap bisa dibandingkan. */
const tunedSpecs = new Map<VehicleEntry, VehicleSpec>(
  VEHICLES.map((entry) => [entry, structuredClone(entry.spec)]),
);

function copyChanges({ stage }: Drive): void {
  const changes = Object.fromEntries(
    [...tunedSpecs].map(([entry, spec]) => [entry.spec.id, changedNumbers(entry.spec, spec)]),
  );
  const camera = changedNumbers(defaultFeel(), stage.feel);
  const text = JSON.stringify({ ...changes, camera });
  // Papan klip butuh HTTPS atau localhost, jadi HP lewat Wi-Fi memakai kotak salin manual.
  const showText = () => prompt('Salin angka ini', text);
  if (!navigator.clipboard) showText();
  else navigator.clipboard.writeText(text).catch(showText);
}

function addStats(gui: GUI, drive: Drive): () => void {
  const stats = { fps: 0, 'draw call': 0, segitiga: 0, 'sim ms/langkah': 0, x: 0, y: 0, 'tumbukan m/s': 0 };
  const folder = gui.addFolder('Statistik');
  for (const key of Object.keys(stats) as Array<keyof typeof stats>)
    folder.add(stats, key).listen().disable();
  let frames = 0;
  let last = performance.now();
  let request = 0;
  const count = (now: number) => {
    request = requestAnimationFrame(count);
    frames++;
    // Bensin dijaga penuh supaya penyetelan tidak terputus.
    drive.session.state.energy = 1;
    stats['tumbukan m/s'] = Number(Math.max(stats['tumbukan m/s'], drive.session.impact.speed).toFixed(1));
    if (now - last < REFRESH_MS) return;
    const { render } = drive.view.renderer.info;
    stats.fps = Math.round((frames * 1000) / (now - last));
    stats['draw call'] = render.calls;
    stats.segitiga = render.triangles;
    stats['sim ms/langkah'] = Number(drive.stepMs.toFixed(3));
    stats.x = Number(drive.session.state.x.toFixed(1));
    stats.y = Number(drive.session.state.y.toFixed(1));
    [frames, last] = [0, now];
  };
  request = requestAnimationFrame(count);
  folder.add({ reset: () => (stats['tumbukan m/s'] = 0) }, 'reset').name('Nolkan tumbukan');
  return () => cancelAnimationFrame(request);
}

const releaseFocus = () => {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
};

export function createDebugPanel(drive: Drive): () => void {
  const gui = new GUI({ title: 'Debug', width: 300 });
  // Fokus yang tertinggal di panel membuat tombol setir tidak terbaca.
  gui.onFinishChange(releaseFocus);
  gui.domElement.addEventListener('click', () => {
    if (document.activeElement instanceof HTMLButtonElement) releaseFocus();
  });
  const stopStats = addStats(gui, drive);
  addCameraControls(gui, drive);
  const names = VEHICLES.map(({ name }) => name);
  const choice = { kendaraan: drive.vehicle.name };
  let specFolder = gui.addFolder('Spesifikasi');
  const select = (name: string) => {
    const entry = VEHICLES.find((candidate) => candidate.name === name)!;
    const spec = tunedSpecs.get(entry)!;
    drive.chooseVehicle(entry, spec);
    specFolder.destroy();
    specFolder = gui.addFolder(`Spesifikasi ${name}`).close();
    addSpecControls(specFolder, spec);
  };
  gui.add(choice, 'kendaraan', names).name('Kendaraan').onChange(select);
  gui.add(drive.session, 'manualShift').name('Gigi manual (mobil)');
  gui.add({ copy: () => copyChanges(drive) }, 'copy').name('Salin angka');
  select(choice.kendaraan);
  if (matchMedia('(pointer: coarse)').matches) gui.close();
  return () => {
    stopStats();
    gui.destroy();
  };
}
