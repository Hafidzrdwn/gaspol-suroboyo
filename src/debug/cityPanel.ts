import type { GUI } from 'lil-gui';
import { ACESFilmicToneMapping, NoToneMapping } from 'three';
import type { City } from '../game/city';
import type { Drive } from '../game/drive';

const FLAT_SUN = '#ffffff';

/** Sakelar efek bagian realisme, supaya biaya tiap efek bisa diukur. */
export function addCityControls(gui: GUI, { view }: Drive, { scene, streamer }: City): void {
  const folder = gui.addFolder('Kota');
  const effects = { cahaya: true, udara: true, menapak: true, aspal: true };
  const warmSun = scene.sun.color.clone();
  const updateFog = () => scene.setFog(effects.udara ? streamer.radius : 0);
  folder.add(streamer, 'radius', 1, 3, 1).name('Radius chunk').onChange(updateFog);
  folder
    .add(effects, 'cahaya')
    .name('1 Cahaya hangat')
    .onChange((on: boolean) => {
      view.renderer.toneMapping = on ? ACESFilmicToneMapping : NoToneMapping;
      if (on) scene.sun.color.copy(warmSun);
      else scene.sun.color.set(FLAT_SUN);
    });
  folder.add(effects, 'udara').name('2 Kabut').onChange(updateFog);
  folder
    .add(effects, 'menapak')
    .name('3 Dinding menapak')
    .onChange((on: boolean) => {
      scene.uniforms.uGrounding.value = Number(on);
    });
  folder
    .add(effects, 'aspal')
    .name('4 Tekstur aspal')
    .onChange((on: boolean) => {
      scene.uniforms.uAsphalt.value = Number(on);
    });
}
