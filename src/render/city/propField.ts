import type { Material, Scene, Vector3 } from 'three';
import type { Solid, SolidGrid } from '../../sim/solidProps';
import { isSolidKind, type SolidKind } from '../../sim/solidRules';
import type { DecodedProps } from '../../world/decodeChunk';
import { chunkCenter } from '../../world/mapFormat';
import { CROWN_M, isTreeKind } from '../../world/treeKinds';
import type { TreeField } from '../trees/treeField';
import { gapToChunk } from './chunkMesh';
import { solidMatrix } from './knockPose';
import { type Layer, PropLayers } from './propLayers';
import { createPoolMaterial, createPoolShape, createPropMaterial, type PropUniforms } from './propMaterial';
import { buildPropShape } from './propShapes';
import type { ReadyChunk } from './readyChunk';

/** Jarak bebas tiang dan benda kecil dari SPBU dan bengkel. */
const PROP_REACH_M = 1.8;

/** Terlihat dari jauh, jadi digambar sampai batas kabut. */
const TALL: ReadonlySet<string> = new Set(['streetLamp/0', 'flag/0', 'flag/1']);

/** Pohon, tiang, dan benda jalan dari data peta. Yang terlihat selalu bisa ditabrak. */
export class PropField {
  readonly solid: Material;
  /** Petak yang tidak boleh ditumbuhi pohon atau tiang. Diisi sebelum chunk pertama. */
  isTaken: (x: number, y: number, reachM: number) => boolean = () => false;
  /** Titik tengah tiap chunk yang dimuat, dan mana saja yang belum tertutup kabut. */
  private readonly centers = new Map<string, readonly [x: number, y: number]>();
  private readonly shown = new Set<string>();
  private readonly pool: Material;
  /** `null` untuk tiang papan, yang digambar bersama papannya di mesh chunk. */
  private readonly kinds = new Map<string, PropLayers | null>();
  private readonly scene: Scene;
  private readonly solids: SolidGrid;
  private readonly trees: TreeField;

  constructor(scene: Scene, uniforms: PropUniforms, solids: SolidGrid, trees: TreeField) {
    this.trees = trees;
    this.scene = scene;
    this.solids = solids;
    this.solid = createPropMaterial(uniforms);
    this.pool = createPoolMaterial(uniforms);
  }

  add(key: string, chunk: ReadyChunk): void {
    this.centers.set(key, [chunkCenter(chunk.cx), chunkCenter(chunk.cy)]);
    for (const part of chunk.props) {
      if (!isSolidKind(part.kind)) continue;
      const solids = this.solidsOf(key, part.kind, part, chunk);
      this.solids.add(key, solids);
      if (isTreeKind(part.kind)) this.trees.add(key, part.kind, part.form, solids);
      else
        this.layersOf(part.kind, part.form)?.set(
          key,
          solids.map((solid) => solidMatrix(solid).clone()),
        );
    }
  }

  remove(key: string): void {
    for (const layers of this.kinds.values()) layers?.delete(key);
    this.centers.delete(key);
    this.shown.delete(key);
    this.solids.remove(key);
    this.trees.remove(key);
  }

  move(solid: Solid): void {
    this.kinds.get(`${solid.kind}/${solid.form}`)?.move(solid.key, solid.index, solidMatrix(solid));
  }

  /** Dipanggil tiap frame. Chunk yang lebih jauh dari `farM` dilewati. */
  update(lampsOn: boolean, eye: Vector3, farM: number, propsM: number): void {
    let isRegrouped = false;
    for (const [key, [x, y]] of this.centers) {
      const isNear = gapToChunk(eye, x, -y) < farM;
      if (isNear === this.shown.has(key)) continue;
      isRegrouped = true;
      if (isNear) this.shown.add(key);
      else this.shown.delete(key);
    }
    this.pool.visible = lampsOn;
    for (const [key, layers] of this.kinds)
      layers?.flush(
        this.shown,
        isRegrouped,
        eye,
        TALL.has(key) ? farM : key.startsWith('utilityPole') ? 2 * propsM : propsM,
      );
  }

  private solidsOf(
    key: string,
    kind: SolidKind,
    { form, instances }: DecodedProps,
    chunk: ReadyChunk,
  ): Solid[] {
    const solids: Solid[] = [];
    // Tajuk pohon di luar petak masih bisa menembus kanopi.
    const reachM = isTreeKind(kind) ? CROWN_M[kind] : PROP_REACH_M;
    for (let i = 0; i < instances.length; i += 4) {
      const x = instances[i]! + chunkCenter(chunk.cx);
      const y = instances[i + 1]! + chunkCenter(chunk.cy);
      if (this.isTaken(x, y, reachM)) continue;
      const [yaw, scale] = [instances[i + 2]!, instances[i + 3]!];
      solids.push({ key, index: solids.length, kind, form, x, y, yaw, scale, knock: null, bend: null });
    }
    return solids;
  }

  private layersOf(kind: SolidKind, form: number): PropLayers | null {
    const found = this.kinds.get(`${kind}/${form}`);
    if (found !== undefined) return found;
    const shape = buildPropShape(kind, form);
    const layers: Layer[] = shape ? [{ geometry: shape, material: this.solid }] : [];
    if (kind === 'streetLamp') layers.push({ geometry: createPoolShape(), material: this.pool });
    const made = shape && new PropLayers(this.scene, layers);
    this.kinds.set(`${kind}/${form}`, made);
    return made;
  }
}
