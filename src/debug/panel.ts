import { GUI } from 'lil-gui';
import type { City } from '../game/city';
import type { Drive } from '../game/drive';
import { VEHICLES, type VehicleEntry } from '../game/vehicles';
import { defaultFeel } from '../render/camera/cameraModes';
import type { VehicleSpec } from '../sim/types';
import { addCameraControls } from './cameraPanel';
import { addConditionControls, addSolidControls } from './conditionPanel';
import { addSpecControls, changedNumbers } from './specTuning';
import { addStats } from './stats';
import { addWorldControls } from './worldPanel';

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

const releaseFocus = () => {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
};

export function createDebugPanel(drive: Drive, city: City | null): () => void {
  const gui = new GUI({ title: 'Debug', width: 300 });
  // Fokus yang tertinggal di panel membuat tombol setir tidak terbaca.
  gui.onFinishChange(releaseFocus);
  gui.domElement.addEventListener('click', () => {
    if (document.activeElement instanceof HTMLButtonElement) releaseFocus();
  });
  const stopStats = addStats(gui, drive, city);
  addConditionControls(gui, drive.session);
  addSolidControls(gui);
  addWorldControls(gui, drive);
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
