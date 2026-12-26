import {
  type Material,
  Matrix4,
  PerspectiveCamera,
  Plane,
  type Scene,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderTarget,
} from 'three';
import { WATER_LEVEL_M } from '../../sim/basin';
import type { View } from '../renderer';
import { createWorldTarget } from '../worldTarget';

/** Dibanding ukuran gambar dunia, per sisi. */
const SCALE = 0.5;
/** Sedikit di bawah permukaan, supaya tidak ada celah di garis air. */
const CLIP_BIAS_M = 0.06;
const TO_UV = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

/** Dunia dilihat dari kamera yang dicerminkan ke bawah permukaan Kalimas. */
export class WaterMirror {
  readonly uniforms = {
    uMirror: { value: null as Texture | null },
    uMirrorShare: { value: 0 },
    uToMirror: { value: new Matrix4() },
  };
  private readonly camera = new PerspectiveCamera();
  private readonly plane = new Plane();
  private readonly clip = new Vector4();
  private readonly corner = new Vector4();
  private readonly target3 = new Vector3();
  private readonly size = new Vector2();
  private target: WebGLRenderTarget | null = null;
  private isHdr = false;

  /** Dipanggil setelah dunia digambar, jadi peta bayangannya tinggal dipakai lagi. `water` disembunyikan. */
  draw({ renderer, camera, isHdr }: View, scene: Scene, water: Material): void {
    this.fit(renderer.getDrawingBufferSize(this.size), isHdr);
    this.aim(camera);
    water.visible = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = true;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = true;
    water.visible = true;
  }

  dispose(): void {
    this.target?.dispose();
    this.target = null;
    this.uniforms.uMirror.value = null;
    this.uniforms.uMirrorShare.value = 0;
  }

  private fit({ x, y }: Vector2, isHdr: boolean): void {
    const [width, height] = [Math.ceil(x * SCALE), Math.ceil(y * SCALE)];
    if (this.target && this.isHdr === isHdr) this.target.setSize(width, height);
    else {
      this.target?.dispose();
      this.target = createWorldTarget(width, height, isHdr);
      this.isHdr = isHdr;
    }
    this.uniforms.uMirror.value = this.target.texture;
  }

  private aim(eye: PerspectiveCamera): void {
    const { camera, target3, uniforms } = this;
    const flip = (v: Vector3) => v.setY(2 * WATER_LEVEL_M - v.y);
    flip(camera.position.copy(eye.position));
    flip(eye.getWorldDirection(target3).add(eye.position));
    camera.up.set(0, 1, 0).applyQuaternion(eye.quaternion);
    camera.up.y *= -1;
    camera.lookAt(target3);
    camera.far = eye.far;
    camera.updateMatrixWorld();
    camera.projectionMatrix.copy(eye.projectionMatrix);
    uniforms.uToMirror.value
      .copy(TO_UV)
      .multiply(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse);
    this.clipAtWater();
  }

  /** Bidang dekat dimiringkan ke permukaan air: http://www.terathon.com/lengyel/Lengyel-Oblique.pdf */
  private clipAtWater(): void {
    const { camera, plane, clip, corner } = this;
    plane.normal.set(0, 1, 0);
    plane.constant = CLIP_BIAS_M - WATER_LEVEL_M;
    plane.applyMatrix4(camera.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const m = camera.projectionMatrix.elements;
    corner.set(
      (Math.sign(clip.x) + m[8]!) / m[0]!,
      (Math.sign(clip.y) + m[9]!) / m[5]!,
      -1,
      (1 + m[10]!) / m[14]!,
    );
    clip.multiplyScalar(2 / clip.dot(corner));
    [m[2], m[6], m[10], m[14]] = [clip.x, clip.y, clip.z + 1, clip.w];
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
}
