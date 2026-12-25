import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  type Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import { BLOOM_FORM, formIndex, type TreeKind } from '../../world/treeKinds';
import { placementMatrix } from '../coords';
import { hash } from '../textures/noise';
import { FlatTrees } from './flatTrees';
import type { Nursery } from './growTrees';
import { createShadeMaterial } from './leafShade';
import type { MipLevel } from './mipChain';
import { TreeCrowd } from './treeCrowd';
import { createFlatMaterial, createTreeMaterial, type TreeUniforms } from './treeMaterials';
import type { TreeMesh } from './treeMesh';

const ANISOTROPY = 4;
/** Pohon dekat dipilih ulang setiap pemain bergerak sejauh ini. */
const RESORT_M = 3;
const FADE_FROM = 0.85;
const BLOOMS = ['#ef9fbd', '#f3c63c', '#f6efec'] as const;

export interface TreeSpot {
  x: number;
  y: number;
  yaw: number;
  scale: number;
}

interface Tree extends TreeSpot {
  form: number;
  tint: Color;
}

/** Rona sedikit berbeda per pohon, selalu sama untuk letak yang sama. */
function tintOf(kind: TreeKind, form: number, { x, y }: TreeSpot): Color {
  const random = (salt: number) => hash(Math.round(x * 10), Math.round(y * 10), salt);
  const light = 0.84 + 0.3 * random(1);
  if (kind === 'tabebuya' && form === BLOOM_FORM)
    return new Color(BLOOMS[Math.floor(random(2) * BLOOMS.length)]).multiplyScalar(light);
  const warm = 0.22 * (random(3) - 0.4);
  return new Color(light * (1 + warm), light, light * (1 - warm));
}

function textureOf(levels: MipLevel[]): DataTexture {
  const [base] = levels as [MipLevel];
  const texture = new DataTexture(base.data, base.width, base.height);
  texture.mipmaps = levels;
  texture.generateMipmaps = false;
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = ANISOTROPY;
  texture.needsUpdate = true;
  return texture;
}

const geometryOf = ({ position, normal, uv, color, traits, index }: TreeMesh) =>
  new BufferGeometry()
    .setAttribute('position', new BufferAttribute(position, 3))
    .setAttribute('normal', new BufferAttribute(normal, 3))
    .setAttribute('uv', new BufferAttribute(uv, 2))
    .setAttribute('color', new BufferAttribute(color, 3))
    .setAttribute('traits', new BufferAttribute(traits, 2))
    .setIndex(new BufferAttribute(index, 1));

/** Semua pohon kota: model penuh di dekat pemain, model sederhana, lalu gambar datar. */
export class TreeField {
  private readonly scene: Scene;
  private readonly uniforms: TreeUniforms;
  private readonly stands = new Map<string, Tree[]>();
  private crowds: Array<{ full: TreeCrowd; simple: TreeCrowd }> = [];
  private flat: FlatTrees | null = null;
  private readonly sortedAt = new Vector3(Number.POSITIVE_INFINITY, 0, 0);
  private readonly matrix = new Matrix4();
  private isStale = true;

  constructor(scene: Scene, uniforms: TreeUniforms) {
    this.scene = scene;
    this.uniforms = uniforms;
  }

  /** Bentuk pohon selesai dibuat. */
  use({ forms, leaves, flat }: Nursery): void {
    const { scene, uniforms } = this;
    const [leafMap, flatMap] = [textureOf(leaves), textureOf(flat)];
    const materials = {
      full: createTreeMaterial(uniforms, leafMap, 'full'),
      simple: createTreeMaterial(uniforms, leafMap, 'simple'),
    };
    this.crowds = forms.map(({ full, simple }) => ({
      full: new TreeCrowd(scene, geometryOf(full), materials.full),
      simple: new TreeCrowd(scene, geometryOf(simple), materials.simple),
    }));
    const frames = forms.map(({ frame }) => new Vector2(frame.radiusM, frame.heightM));
    const flatUniforms = { ...uniforms, uFrames: { value: frames } };
    this.flat = new FlatTrees(
      scene,
      createFlatMaterial(flatUniforms, flatMap),
      createShadeMaterial(flatUniforms, flatMap),
    );
    this.isStale = true;
  }

  add(key: string, kind: TreeKind, form: number, spots: readonly TreeSpot[]): void {
    const trees = spots.map(
      ({ x, y, yaw, scale }): Tree => ({
        x,
        y,
        yaw,
        scale,
        form: formIndex(kind, form),
        tint: tintOf(kind, form, { x, y, yaw, scale }),
      }),
    );
    this.stands.set(key, [...(this.stands.get(key) ?? []), ...trees]);
    this.isStale = true;
  }

  remove(key: string): void {
    if (this.stands.delete(key)) this.isStale = true;
  }

  /** Jarak model penuh dan sederhana, dan apakah pohon dekat membuat bayangan sungguhan. */
  setDetail(fullM: number, simpleM: number, castShadow: boolean): void {
    this.uniforms.uTreeFar.value.set(fullM, simpleM);
    for (const { full } of this.crowds) full.castShadow = castShadow;
    this.sortedAt.x = Number.POSITIVE_INFINITY;
  }

  /** Dipanggil tiap frame setelah `uEye` diisi. */
  update(): void {
    if (!this.flat) return;
    const eye = this.uniforms.uEye.value;
    if (this.isStale) this.fillFlat(this.flat);
    this.flat.shaded = this.uniforms.uShade.value.z > 0;
    if (!this.isStale && eye.distanceTo(this.sortedAt) < RESORT_M) return;
    this.isStale = false;
    this.sortedAt.copy(eye);
    this.sortNear(eye);
  }

  private fillFlat(flat: FlatTrees): void {
    const trees = [...this.stands.values()].flat();
    flat.fill(trees.length, (place, look) => {
      for (const [i, { x, y, yaw, scale, tint, form }] of trees.entries()) {
        const { 12: sceneX, 14: sceneZ } = placementMatrix(this.matrix, x, y, yaw, scale).elements;
        place.set([sceneX!, sceneZ!, yaw, scale], i * 4);
        look.set([tint.r, tint.g, tint.b, form], i * 4);
      }
    });
  }

  private sortNear(eye: Vector3): void {
    const { x: fullM, y: simpleM } = this.uniforms.uTreeFar.value;
    for (const { full, simple } of this.crowds) {
      full.clear();
      simple.clear();
    }
    for (const trees of this.stands.values()) {
      for (const { x, y, yaw, scale, tint, form } of trees) {
        const away = Math.hypot(x - eye.x, y + eye.z);
        if (away > simpleM + RESORT_M) continue;
        placementMatrix(this.matrix, x, y, yaw, scale);
        const { full, simple } = this.crowds[form]!;
        if (away < fullM + RESORT_M) full.push(this.matrix, tint);
        if (away > fullM * FADE_FROM - RESORT_M - eye.y) simple.push(this.matrix, tint);
      }
    }
    for (const { full, simple } of this.crowds) {
      full.finish();
      simple.finish();
    }
  }
}
