import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  type Scene,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Bot } from '../../sim/traffic/bot';
import type { BotKind } from '../../sim/traffic/botKinds';
import { placementMatrix } from '../coords';

const CAPACITY = 48;
const CAR_PAINTS = ['#d9d9d6', '#1f2226', '#8d9196', '#a3262a', '#27466e', '#e8e4d8'];
const LOOKS: Record<BotKind, { heightM: number; paints: readonly string[] }> = {
  bike: { heightM: 1.55, paints: ['#24272c', '#a3262a', '#2d4f86', '#c9c9c4'] },
  ojek: { heightM: 1.55, paints: ['#2f9a4c'] },
  familyCar: { heightM: 1.7, paints: CAR_PAINTS },
  hatchback: { heightM: 1.5, paints: ['#c8a02c', ...CAR_PAINTS] },
  angkot: { heightM: 1.85, paints: ['#e0b62e', '#3b7fb5', '#7d4a2c'] },
  pickup: { heightM: 1.75, paints: ['#1f2226', '#d9d9d6'] },
  bus: { heightM: 3.1, paints: ['#c02a2f'] },
  becak: { heightM: 1.6, paints: ['#2c6f9e', '#b5452f'] },
};
/** Bodi bawah selebar kendaraannya, dan kabin yang lebih kecil di atasnya. */
const BODY = { from: 0.12, to: 0.58, long: 1, wide: 1, shade: 1 } as const;
const CABIN = { from: 0.58, to: 1, long: 0.62, wide: 0.86, shade: 0.35 } as const;

function block({ from, to, long, wide, shade }: typeof BODY | typeof CABIN): BufferGeometry {
  const box = new BoxGeometry(long, to - from, wide).translate(0, (from + to) / 2, 0);
  const shades = new Array(box.getAttribute('position').count * 3).fill(shade);
  return box.setAttribute('color', new Float32BufferAttribute(shades, 3));
}

const matrix = new Matrix4();
const size = new Matrix4();
const paint = new Color();

/** Bot sebagai kotak berwarna, sebelum model kendaraannya ada. */
export class BotBoxes {
  private readonly mesh = new InstancedMesh(
    mergeGeometries([block(BODY), block(CABIN)]),
    new MeshLambertMaterial({ vertexColors: true }),
    CAPACITY,
  );
  /** Bot yang warnanya sudah terpasang di tiap urutan. */
  private readonly painted: Array<Bot | null> = new Array(CAPACITY).fill(null);

  constructor(scene: Scene) {
    const { mesh } = this;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.setColorAt(0, paint);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.count = 0;
    scene.add(mesh);
  }

  /** `blend` bagian jalan dari letak sebelumnya ke letak terakhir. */
  show(bots: readonly Bot[], blend: number): void {
    const { mesh } = this;
    mesh.count = Math.min(CAPACITY, bots.length);
    for (let i = 0; i < mesh.count; i++) {
      const bot = bots[i]!;
      const { before, traits } = bot;
      const turn = bot.yaw - before.yaw;
      const yaw = before.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
      const x = before.x + (bot.x - before.x) * blend;
      placementMatrix(matrix, x, before.y + (bot.y - before.y) * blend, yaw, 1);
      size.makeScale(traits.lengthM, LOOKS[bot.kind].heightM, traits.widthM);
      mesh.setMatrixAt(i, matrix.multiply(size));
      if (this.painted[i] !== bot) this.paint(i, bot);
    }
    mesh.instanceMatrix.needsUpdate = mesh.count > 0;
  }

  private paint(i: number, bot: Bot): void {
    const { paints } = LOOKS[bot.kind];
    this.painted[i] = bot;
    this.mesh.setColorAt(i, paint.set(paints[Math.floor(bot.taste * paints.length) % paints.length]!));
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
