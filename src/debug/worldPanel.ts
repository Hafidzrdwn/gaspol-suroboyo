import type { GUI } from 'lil-gui';
import { ACESFilmicToneMapping, NoToneMapping } from 'three';
import type { Drive } from '../game/drive';
import type { FpsMode, QualityMode } from '../game/tierPicker';
import { TIME_PRESETS, worldClock } from '../game/worldClock';
import type { Effects, QualityTier } from '../render/quality';

const TIER_NAMES: Record<QualityTier, string> = {
  low: 'Rendah',
  medium: 'Sedang',
  high: 'Tinggi',
  ultra: 'Ultra',
};
const MODES: Record<string, QualityMode> = {
  Otomatis: 'auto',
  ...Object.fromEntries(Object.entries(TIER_NAMES).map(([tier, name]) => [name, tier as QualityTier])),
};
const FPS: Record<string, FpsMode> = { Otomatis: 'auto', '30': '30', '60': '60' };

/** Semua teknik gambar yang bisa dimatikan sendiri-sendiri. */
const TECHNIQUES: Record<keyof Effects, string> = {
  light: 'Cahaya hangat (ACES)',
  haze: 'Kabut',
  clouds: 'Awan',
  glare: 'Silau matahari',
  grounding: 'Dinding menapak',
  asphalt: 'Tekstur permukaan',
  sheen: 'Pantulan kaca dan aspal',
  gloss: 'Kilap matahari',
  rim: 'Tepi terang dan daun tembus',
  sway: 'Pohon bergoyang',
  leafShade: 'Bayangan daun palsu',
  shadow: 'Bayangan matahari',
  softShadow: 'Tepi bayangan lembut',
  skyMirror: 'Pantulan langit di kendaraan',
  mirrors: 'Spion hidup',
  waterMirror: 'Pantulan bidang di Kalimas',
  caustics: 'Kaustik di tanggul',
  halos: 'Pendar lampu',
  lampMap: 'Peta cahaya lampu jalan',
  adaptation: 'Mata menyesuaikan terang',
  heat: 'Fatamorgana',
  shimmer: 'Getar panas',
  dust: 'Debu melayang',
  bloom: 'Pendar layar dan berkas cahaya',
  particles: 'Debu dan percikan',
  depthFirst: 'Kedalaman kota lebih dulu',
  covered: 'Lewati yang tertutup gedung',
  lite: 'Shader murah di Rendah',
};
/** Yang mengubah peta bayangan atau urutan gambar, jadi tingkatnya diterapkan ulang. */
const NEEDS_REFRESH: ReadonlySet<string> = new Set(['shadow', 'softShadow', 'bloom', 'lite']);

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

function addTierControls(gui: GUI, { graphics, scene }: Drive): void {
  const folder = gui.addFolder('Kualitas');
  const choose = () => graphics.choose(graphics.mode, graphics.fpsMode);
  folder.add(graphics, 'mode', MODES).name('Kualitas').onChange(choose);
  folder.add(graphics, 'fpsMode', FPS).name('Batas FPS').onChange(choose);
  const shown = {
    get tier() {
      return `${TIER_NAMES[graphics.choice.tier]}, ${graphics.choice.fps} FPS`;
    },
    get pixels() {
      return `${Math.round(graphics.pixelShare * 100)}%`;
    },
    get reason() {
      return graphics.choice.reason;
    },
    get p90() {
      return Number(graphics.p90Ms.toFixed(1));
    },
  };
  folder.add(shown, 'tier').name('Dipakai').listen().disable();
  folder.add(shown, 'p90').name('p90 (ms)').listen().disable();
  folder.add(shown, 'reason').name('Alasan').listen().disable();
  folder.add(shown, 'pixels').name('Resolusi').listen().disable();
  folder.add(graphics, 'gpu').name('GPU').disable();
  folder.add(scene, 'surfacesMs').name('Tekstur (ms)').listen().disable();
  folder.add(scene, 'treesMs').name('Pohon (ms)').listen().disable();
}

/** Jam, tingkat kualitas, dan sakelar tiap teknik supaya biayanya bisa diukur. */
export function addWorldControls(gui: GUI, drive: Drive): void {
  const { view, scene, graphics } = drive;
  addTimeControls(gui);
  addTierControls(gui, drive);
  const folder = gui.addFolder('Teknik');
  for (const [key, name] of Object.entries(TECHNIQUES) as Array<[keyof Effects, string]>) {
    const toggle = folder.add(scene.effects, key).name(name);
    if (NEEDS_REFRESH.has(key)) toggle.onChange(() => graphics.refresh());
    if (key === 'light')
      toggle.onChange((on: boolean) => {
        view.renderer.toneMapping = on ? ACESFilmicToneMapping : NoToneMapping;
      });
  }
}
