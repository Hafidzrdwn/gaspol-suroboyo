import { Color, Matrix4, type Scene, Vector2, Vector3 } from 'three';
import { BLOOM_FORM, formIndex, type TreeKind } from '../../world/treeKinds';
import type { Horizon } from '../city/horizon';
import { placementMatrix } from '../coords';
import { hash } from '../textures/noise';
import { FlatTrees } from './flatTrees';
import type { Nursery } from './growTrees';
import { createShadeMaterial } from './leafShade';
import { geometryOf, textureOf } from './treeAssets';
import { TreeCrowd } from './treeCrowd';
import { createFlatMaterial, createTreeMaterial, type TreeUniforms } from './treeMaterials';

/** Pohon dekat dipilih ulang setiap pemain bergerak sejauh ini. */
const RESORT_M = 3;
const FADE_FROM = 0.85;
/** Jarak model yang membuat semua pohon tampil sebagai gambar datar. */
const ALL_FLAT_M = 0.01;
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

/** Semua pohon kota: model penuh di dekat pemain, model sederhana, lalu gambar datar. */
export class TreeField {
  private readonly scene: Scene;
  private readonly uniforms: TreeUniforms;
  private readonly stands = new Map<string, Tree[]>();
  private crowds: Array<{ full: TreeCrowd; simple: TreeCrowd }> = [];
  private flat: FlatTrees | null = null;
  /** Ukuran tiap bentuk pohon pada skala 1. */
  private frames: Vector2[] = [];
  private castShadow = false;
  /** Pohon dekat yang dilewati karena tertutup gedung sejak pemilihan terakhir. */
  private readonly behind: Tree[] = [];
  /** Chunk yang gambar datarnya belum dikirim. */
  private readonly waiting = new Set<string>();
  private readonly sortedAt = new Vector3(Number.POSITIVE_INFINITY, 0, 0);
  private readonly matrix = new Matrix4();
  private readonly detailM = new Vector2();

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
    this.frames = frames;
    const flatUniforms = { ...uniforms, uFrames: { value: frames } };
    this.flat = new FlatTrees(
      scene,
      createFlatMaterial(flatUniforms, flatMap),
      createShadeMaterial(flatUniforms, flatMap),
    );
    for (const key of this.stands.keys()) this.waiting.add(key);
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
    this.waiting.add(key);
  }

  remove(key: string): void {
    this.waiting.delete(key);
    if (!this.stands.delete(key)) return;
    this.flat?.drop(key);
    this.forget();
  }

  /** Jarak model penuh dan sederhana, dan apakah pohon dekat membuat bayangan sungguhan. */
  setDetail(fullM: number, simpleM: number, castShadow: boolean): void {
    this.uniforms.uTreeFar.value.set(fullM, simpleM);
    this.castShadow = castShadow;
    for (const { full } of this.crowds) full.castShadow = castShadow;
    this.forget();
  }

  /** Di pantulan sungai, pohon cukup gambar datarnya. Dikembalikan setelah pantulannya digambar. */
  setFlat(on: boolean): void {
    const { value } = this.uniforms.uTreeFar;
    if (on) {
      this.detailM.copy(value);
      value.setScalar(ALL_FLAT_M);
    } else value.copy(this.detailM);
    for (const { full, simple } of this.crowds) full.isShown = simple.isShown = !on;
  }

  /** Dipanggil tiap frame setelah `uEye` diisi. `horizon` garis atap gedung di sekeliling mata. */
  update(horizon: Horizon | null): void {
    if (!this.flat) return;
    const eye = this.uniforms.uEye.value;
    for (const key of this.waiting) this.sendFlat(this.flat, key);
    this.flat.shaded = this.uniforms.uShade.value.z > 0;
    const isNear = this.waiting.size === 0 && eye.distanceTo(this.sortedAt) < RESORT_M;
    this.waiting.clear();
    // Pohon yang baru muncul dari balik gedung langsung ikut digambar di frame yang sama.
    if (isNear && horizon && this.behind.every((tree) => this.isBehind(tree, horizon))) return;
    if (isNear && !horizon && this.behind.length === 0) return;
    this.sortedAt.copy(eye);
    this.sortNear(eye, horizon);
  }

  private isBehind({ x, y, scale, form }: Tree, horizon: Horizon): boolean {
    const frame = this.frames[form]!;
    const radiusM = frame.x * scale;
    return horizon.hides(x - radiusM, y - radiusM, x + radiusM, y + radiusM, frame.y * scale);
  }

  private forget(): void {
    this.sortedAt.x = Number.POSITIVE_INFINITY;
  }

  private sendFlat(flat: FlatTrees, key: string): void {
    const trees = this.stands.get(key) ?? [];
    flat.put(key, trees.length, (place, look) => {
      for (const [i, { x, y, yaw, scale, tint, form }] of trees.entries()) {
        const { 12: sceneX, 14: sceneZ } = placementMatrix(this.matrix, x, y, yaw, scale).elements;
        place.set([sceneX!, sceneZ!, yaw, scale], i * 4);
        look.set([tint.r, tint.g, tint.b, form], i * 4);
      }
    });
  }

  private sortNear(eye: Vector3, horizon: Horizon | null): void {
    const { x: fullM, y: simpleM } = this.uniforms.uTreeFar.value;
    // Pohon penuh yang membuat bayangan tetap digambar walau batangnya sendiri tertutup.
    const shadedM = this.castShadow ? fullM + RESORT_M : 0;
    this.behind.length = 0;
    for (const { full, simple } of this.crowds) {
      full.clear();
      simple.clear();
    }
    for (const trees of this.stands.values()) {
      for (const tree of trees) {
        const { x, y, yaw, scale, tint, form } = tree;
        const away = Math.hypot(x - eye.x, y + eye.z);
        if (away > simpleM + RESORT_M) continue;
        if (horizon && away > shadedM && this.isBehind(tree, horizon)) {
          this.behind.push(tree);
          continue;
        }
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
