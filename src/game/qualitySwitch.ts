import type { Quality } from '../render/quality';
import type { View } from '../render/renderer';
import type { Daylight } from '../render/sky/daylight';
import type { VehicleStage } from '../render/vehicleStage';
import type { DriveWorld } from './driveWorld';

interface Parts {
  view: View;
  scene: Daylight;
  stage: VehicleStage;
  world: DriveWorld;
}

/** Mengganti kualitas tanpa menahan gambar: yang lama tetap dipakai sampai shader yang baru siap. */
export class QualitySwitch {
  private readonly parts: Parts;
  private shown: Quality | null = null;
  private wanted: Quality | null = null;

  constructor(parts: Parts) {
    this.parts = parts;
  }

  /** `isDrawn` kalau dunia sedang tampil. Sebelum itu boleh langsung diganti. */
  async to(next: Quality, isDrawn: boolean): Promise<void> {
    const { view, scene, stage, world } = this.parts;
    const isHdr = next.bloom && scene.effects.bloom;
    this.wanted = next;
    if (this.shown && isDrawn) {
      // Shader mengikuti keadaan dunia saat disusun, jadi kualitas barunya dipasang sekejap.
      this.dress(next);
      const compiled = view.compile(scene, stage.openCockpit(), isHdr);
      this.dress(this.shown);
      await compiled;
      if (this.wanted !== next) return;
    }
    this.shown = next;
    this.dress(next);
    view.setBloom(isHdr);
    world.setReach?.(next.chunkRadius);
    if (world.traffic) world.traffic.limit = next.bots;
  }

  cancel(): void {
    this.wanted = null;
  }

  private dress(quality: Quality): void {
    this.parts.scene.setQuality(quality);
    this.parts.stage.setQuality(quality);
  }
}
