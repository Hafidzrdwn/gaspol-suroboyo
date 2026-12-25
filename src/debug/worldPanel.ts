import type { GUI } from 'lil-gui';
import { ACESFilmicToneMapping, NoToneMapping } from 'three';
import type { Drive } from '../game/drive';
import type { QualityMode } from '../game/graphics';
import { TIME_PRESETS, worldClock } from '../game/worldClock';

const MODES: Record<string, QualityMode> = {
  Auto: 'auto',
  Hemat: 'low',
  Sedang: 'medium',
  Tinggi: 'high',
};

function addTimeControls(gui: GUI): void {
  const folder = gui.addFolder('Waktu');
  const time = { suasana: worldClock.fixed, jam: worldClock.hours() };
  const slider = folder.add(time, 'jam', 0, 23.99, 0.01).name('Jam');
  slider.onChange((hours: number) => {
    worldClock.fixed = hours;
  });
  folder
    .add(time, 'suasana', { ...TIME_PRESETS })
    .name('Suasana')
    .onChange((hours: number | null) => {
      worldClock.fixed = hours;
      time.jam = worldClock.hours();
      slider.updateDisplay();
    });
}

/** Jam, tingkat kualitas, dan sakelar tiap efek supaya biayanya bisa diukur. */
export function addWorldControls(gui: GUI, { view, scene, graphics }: Drive): void {
  addTimeControls(gui);
  const folder = gui.addFolder('Grafis');
  const { effects } = scene;
  folder
    .add(graphics, 'mode', MODES)
    .name('Kualitas')
    .onChange((mode: QualityMode) => graphics.choose(mode));
  folder.add(graphics, 'tier').name('Dipakai').listen().disable();
  folder.add(graphics, 'pixelRatio').name('Rasio piksel').listen().disable();
  folder
    .add(effects, 'light')
    .name('1 Cahaya hangat')
    .onChange((on: boolean) => {
      view.renderer.toneMapping = on ? ACESFilmicToneMapping : NoToneMapping;
    });
  folder.add(effects, 'haze').name('2 Kabut');
  folder.add(effects, 'grounding').name('3 Dinding menapak');
  folder.add(effects, 'asphalt').name('4 Tekstur aspal');
  folder.add(scene, 'surfacesMs').name('Tekstur (ms)').listen().disable();
  folder.add(scene, 'treesMs').name('Pohon (ms)').listen().disable();
  folder.add(effects, 'sheen').name('5 Pantulan');
  folder.add(effects, 'sway').name('6 Pohon bergoyang');
  folder
    .add(effects, 'shadow')
    .name('7 Bayangan')
    .onChange(() => graphics.choose(graphics.mode));
  folder.add(effects, 'particles').name('8 Debu dan percikan');
  folder.add(effects, 'leafShade').name('9 Bayangan daun palsu');
}
