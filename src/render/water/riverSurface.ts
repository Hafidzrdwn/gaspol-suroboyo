import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Frustum,
  type IUniform,
  Matrix4,
  Mesh,
  type Object3D,
  type PerspectiveCamera,
  type Scene,
  ShaderMaterial,
  type Texture,
  UniformsLib,
  UniformsUtils,
  type Vector3,
} from 'three';
import { WATER_LEVEL_M } from '../../sim/basin';
import { lag } from '../../sim/math';
import type { WaterSheet } from '../city/readyChunk';
import { toScene } from '../coords';
import type { View } from '../renderer';
import { airUniform } from '../sky/air';
import type { Daylight } from '../sky/daylight';
import { ringUniform } from './rings';
import { WaterMirror } from './waterMirror';
import { WATER_FRAGMENT, WATER_VERTEX } from './waterShader';

/** Lebih jauh dari ini, air hanya beberapa baris piksel. */
const MIRROR_FROM_M = 180;
const FADE_S = 0.15;
/** Matahari sekuat ini sudah memberi kilap penuh. */
const FULL_SUN = 3;

interface Shared {
  uSurfaces: IUniform<Texture>;
  uTime: IUniform<number>;
  uToShine: IUniform<Vector3>;
}

/** Permukaan Kalimas dari semua chunk yang dimuat, dengan satu bahan dan satu pantulan. */
export class RiverSurface {
  private readonly mirror = new WaterMirror();
  private readonly lit = new Color();
  private readonly shine = { value: 1 };
  private readonly material: ShaderMaterial;
  private readonly boxes = new Map<Object3D, Box3>();
  private readonly frustum = new Frustum();
  private readonly toClip = new Matrix4();
  private hasPicture = false;

  constructor(scene: Scene, shared: Shared) {
    this.material = new ShaderMaterial({
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
      side: DoubleSide,
      fog: true,
      uniforms: {
        ...UniformsUtils.clone(UniformsLib.fog),
        ...shared,
        ...this.mirror.uniforms,
        uAir: airUniform,
        uRings: ringUniform,
        uLit: { value: this.lit },
        uShine: this.shine,
      },
    });
    // Selalu ada di scene, jadi shadernya sudah siap sebelum pemain sampai di sungai.
    const sample = new Mesh(new BufferGeometry(), this.material);
    sample.geometry.setAttribute('position', new BufferAttribute(new Int16Array(12), 4));
    sample.visible = false;
    scene.add(sample);
  }

  /** `chunk` mesh kota tempat air ini berada, jadi keduanya tampil dan hilang bersama. */
  add(chunk: Object3D, { position, index, box: [left, low, right, high] }: WaterSheet): void {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 4));
    geometry.setIndex(new BufferAttribute(index, 1));
    chunk.add(new Mesh(geometry, this.material));
    const box = new Box3();
    toScene(box.min, left, high, WATER_LEVEL_M);
    toScene(box.max, right, low, WATER_LEVEL_M);
    this.boxes.set(chunk, box);
  }

  remove(chunk: Object3D): void {
    if (!this.boxes.delete(chunk)) return;
    for (const child of chunk.children)
      if (child instanceof Mesh && child.material === this.material) child.geometry.dispose();
  }

  update({ sun, sky, toLight, effects }: Daylight): void {
    const direct = sun.intensity * Math.max(0, toLight.y);
    this.lit.copy(sun.color).multiplyScalar(direct);
    this.lit.r += sky.color.r * sky.intensity;
    this.lit.g += sky.color.g * sky.intensity;
    this.lit.b += sky.color.b * sky.intensity;
    this.lit.multiplyScalar(1 / Math.PI);
    this.shine.value = effects.gloss ? Math.min(1, sun.intensity / FULL_SUN) : 0;
  }

  /** Air di depan kamera yang cukup dekat untuk dipantulkan. */
  isNear(camera: PerspectiveCamera): boolean {
    if (camera.position.y <= WATER_LEVEL_M) return false;
    this.frustum.setFromProjectionMatrix(
      this.toClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const [chunk, box] of this.boxes)
      if (
        chunk.visible &&
        box.distanceToPoint(camera.position) < MIRROR_FROM_M &&
        this.frustum.intersectsBox(box)
      )
        return true;
    return false;
  }

  /** Menggambar pantulan untuk frame berikutnya. `isMyTurn` bergantian dengan spion. */
  reflect(view: View, scene: Scene, isMyTurn: boolean, dt: number): void {
    const { uMirrorShare } = this.mirror.uniforms;
    if (isMyTurn || !this.hasPicture) this.mirror.draw(view, scene, this.material);
    uMirrorShare.value = this.hasPicture ? lag(uMirrorShare.value, 1, dt, FADE_S) : 0;
    this.hasPicture = true;
  }

  /** Tanpa pantulan bidang, air hanya memantulkan langit. */
  rest(isOff: boolean): void {
    this.hasPicture = false;
    this.mirror.uniforms.uMirrorShare.value = 0;
    if (isOff) this.mirror.dispose();
  }
}
