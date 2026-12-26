import {
  Color,
  CubeCamera,
  CylinderGeometry,
  type DirectionalLight,
  Float32BufferAttribute,
  HalfFloatType,
  type HemisphereLight,
  type IUniform,
  LinearMipmapLinearFilter,
  Mesh,
  MeshLambertMaterial,
  Scene,
  type Texture,
  Vector3,
  WebGLCubeRenderTarget,
  type WebGLRenderer,
} from 'three';
import type { ShineUniforms } from '../shine';

const NEAR_M = 0.1;
const FAR_M = 1500;
const BLOCKS = 40;
const BLOCK_DISTANCE_M = 60;
const HEIGHTS_M = [9, 14, 7, 11, 24, 8, 12, 6, 17, 10] as const;
const WALLS = ['#d8d1c4', '#4a6030', '#b9b2a6', '#c9b59a', '#8f9aa3', '#3f5529', '#d9d6cd'] as const;
const EYE_M = 1.2;
const ROAD = '#5d5f62';
/** Sisi peta. Bahan yang lebih kasar membaca mipmap yang lebih kecil. */
const SIZE = 128;

/** Dibaca semua bahan kendaraan dan kokpit. */
export const skyLook: ShineUniforms & { uSky: IUniform<Texture | null>; uHasSky: IUniform<number> } = {
  uSky: { value: null },
  uHasSky: { value: 0 },
  uToShine: { value: new Vector3(0, 1, 0) },
  uShine: { value: 1 },
  uRim: { value: 1 },
};

/** Jalan dan deretan gedung kasar di sekeliling, cukup untuk pantulan yang tidak kosong. */
function street(): Mesh {
  const shape = new CylinderGeometry(BLOCK_DISTANCE_M, BLOCK_DISTANCE_M, 1, BLOCKS, 1, true);
  const wall = shape.toNonIndexed();
  const position = wall.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const color = new Color();
  for (let i = 0; i < position.count; i++) {
    const block = Math.floor(i / 6);
    const height = HEIGHTS_M[(block * 7) % HEIGHTS_M.length]!;
    position.setY(i, position.getY(i) > 0 ? height : -EYE_M);
    color.set(WALLS[(block * 5) % WALLS.length]!).toArray(colors, i * 3);
  }
  // Dilihat dari dalam, jadi arahnya dibalik supaya sisi yang terkena matahari benar.
  wall.scale(-1, 1, 1);
  wall.computeVertexNormals();
  wall.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return new Mesh(wall, new MeshLambertMaterial({ vertexColors: true, fog: false }));
}

function road(): Mesh {
  const shape = new CylinderGeometry(BLOCK_DISTANCE_M, BLOCK_DISTANCE_M, 0.1, 24).translate(0, -EYE_M, 0);
  return new Mesh(shape, new MeshLambertMaterial({ color: ROAD, fog: false }));
}

/** Peta lingkungan kecil: langit, jalan, dan gedung kasar yang dipantulkan cat dan kaca kendaraan. */
export class SkyMirror {
  private readonly scene = new Scene();
  private readonly sun: DirectionalLight;
  private readonly sky: HemisphereLight;
  private readonly target = new WebGLCubeRenderTarget(SIZE, {
    type: HalfFloatType,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  });
  private readonly camera = new CubeCamera(NEAR_M, FAR_M, this.target);

  constructor(dome: Mesh, sun: DirectionalLight, sky: HemisphereLight) {
    this.sun = sun.clone();
    this.sky = sky.clone();
    this.sun.castShadow = false;
    const seen = new Mesh(dome.geometry, dome.material);
    seen.frustumCulled = false;
    this.scene.add(seen, street(), road(), this.sun, this.sky);
  }

  /** Enam gambar kecil, jadi hanya dipanggil saat langitnya sudah berubah. */
  draw(renderer: WebGLRenderer, sun: DirectionalLight, sky: HemisphereLight): void {
    this.sun.color.copy(sun.color);
    this.sun.intensity = sun.intensity;
    this.sun.position.copy(sun.position).sub(sun.target.position);
    this.sky.copy(sky);
    renderer.autoClear = true;
    this.camera.update(renderer, this.scene);
    skyLook.uSky.value = this.target.texture;
  }
}
