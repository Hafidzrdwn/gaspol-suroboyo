import type { Object3D, Scene } from 'three';
import type { View } from './renderer';
import type { Daylight } from './sky/daylight';
import type { StageFrame } from './stageFrame';
import type { VehicleStage } from './vehicleStage';

interface WarmUp {
  view: View;
  world: Daylight;
  stage: VehicleStage;
  frame: StageFrame;
}

/** Cahaya dilewati, karena jumlahnya menentukan bentuk semua shader. */
const isLight = (node: Object3D) => 'isLight' in node;

/** Yang tersembunyi dan di belakang kamera ikut digambar, jadi datanya sudah ada di GPU saat dibutuhkan. */
function drawEverything(scene: Scene, draw: () => void): void {
  const before: { node: Object3D; visible: boolean; frustumCulled: boolean }[] = [];
  scene.traverse((node) => {
    if (isLight(node)) return;
    before.push({ node, visible: node.visible, frustumCulled: node.frustumCulled });
    node.visible = true;
    node.frustumCulled = false;
  });
  draw();
  for (const { node, visible, frustumCulled } of before) Object.assign(node, { visible, frustumCulled });
}

/** Semua yang membuat gambar pertama tersendat dikerjakan di sini, selama layar muat masih tampil. */
export async function warmUp({ view, world, stage, frame }: WarmUp, isClosed: () => boolean): Promise<void> {
  await view.compile(world, stage.openCockpit());
  if (isClosed()) return;
  const { mode } = stage;
  for (const each of ['rider', mode] as const) {
    stage.setMode(each, frame.motion);
    stage.render(frame, 0);
  }
  drawEverything(world.scene, () => view.render(world, null));
}
