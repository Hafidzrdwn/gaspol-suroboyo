import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshBasicMaterial } from 'three';
import { RED_BOX_ORDER } from '../../world/roadTraits';
import { DEPTH_PER_RANK } from '../city/cityShader';

const CAPACITY = 320;
const CORNERS = 4;
const STEP_M = 0.3;
/** Jeda sejauh ini memutus garisnya, misalnya setelah kendaraan dipindah. */
const BREAK_M = 2;
const ABOVE_ROAD_M = 0.022;
/** Ruas tertua memudar bertahap sebelum ditimpa. */
const FADING = 24;
const FADE = 0.86;

export interface MarkLook {
  rgb: readonly [r: number, g: number, b: number];
  opacity: number;
  halfWidthM: number;
}

interface Trail {
  isOpen: boolean;
  x: number;
  y: number;
  /** Tepi kiri dan kanan ujung terakhirnya. */
  edge: [lx: number, ly: number, rx: number, ry: number];
}

const newTrail = (): Trail => ({ isOpen: false, x: 0, y: 0, edge: [0, 0, 0, 0] });

/** Jejak ban sebagai pita di aspal, dalam satu mesh berukuran tetap. */
export class TyreMarks {
  readonly mesh: Mesh;
  private readonly position = new BufferAttribute(new Float32Array(CAPACITY * CORNERS * 3), 3);
  private readonly color = new BufferAttribute(new Float32Array(CAPACITY * CORNERS * 4), 4);
  private readonly trails = [newTrail(), newTrail()];
  private next = 0;

  constructor() {
    const geometry = new BufferGeometry()
      .setAttribute('position', this.position.setUsage(DynamicDrawUsage))
      .setAttribute('color', this.color.setUsage(DynamicDrawUsage));
    geometry.setIndex(
      Array.from({ length: CAPACITY }, (_, i) => [0, 1, 2, 2, 1, 3].map((v) => v + i * CORNERS)).flat(),
    );
    const material = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
    // Jalan yang bertumpuk diurutkan lewat kedalaman, jadi jejaknya harus di atas urutan tertinggi.
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        gl_Position.z -= ${RED_BOX_ORDER + 4}.0 * ${DEPTH_PER_RANK} * gl_Position.w;`,
      );
    };
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Menyambung jejak satu roda ke titik ini. `heightM` tinggi tanahnya. */
  draw(wheel: 0 | 1, x: number, y: number, heightM: number, look: MarkLook): void {
    const trail = this.trails[wheel]!;
    const [dx, dy] = [x - trail.x, y - trail.y];
    const length = Math.hypot(dx, dy);
    if (trail.isOpen && length < STEP_M) return;
    const isJoined = trail.isOpen && length < BREAK_M;
    const [ox, oy] = isJoined ? [(-dy / length) * look.halfWidthM, (dx / length) * look.halfWidthM] : [0, 0];
    const [lx, ly, rx, ry] = trail.edge;
    trail.edge = [x + ox, y + oy, x - ox, y - oy];
    Object.assign(trail, { isOpen: true, x, y });
    if (isJoined) this.write([lx, ly, rx, ry, ...trail.edge], heightM + ABOVE_ROAD_M, look);
  }

  lift(): void {
    for (const trail of this.trails) trail.isOpen = false;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
  }

  private write(corners: readonly number[], height: number, { rgb, opacity }: MarkLook): void {
    const first = this.next * CORNERS;
    for (let i = 0; i < CORNERS; i++) {
      this.position.setXYZ(first + i, corners[i * 2]!, height, -corners[i * 2 + 1]!);
      this.color.setXYZW(first + i, ...rgb, opacity);
    }
    this.next = (this.next + 1) % CAPACITY;
    for (let n = 0; n < FADING * CORNERS; n++) {
      const i = (this.next * CORNERS + n) % (CAPACITY * CORNERS);
      this.color.setW(i, this.color.getW(i) * FADE);
    }
    this.position.needsUpdate = true;
    this.color.needsUpdate = true;
    this.mesh.visible = true;
  }
}
