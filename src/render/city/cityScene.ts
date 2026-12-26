import { type PerspectiveCamera, Vector2, Vector3 } from 'three';
import type { RoughRoad } from '../../sim/roughRoad';
import type { Solid, SolidGrid } from '../../sim/solidProps';
import { readBumps } from '../../world/bumps';
import { CHUNK_SIZE_M } from '../../world/mapFormat';
import type { SignalLight } from '../../world/mapLoader';
import type { BakedModel } from '../../world/modelLoader';
import type { GroundFocus } from '../motion';
import type { Quality } from '../quality';
import { createBlankSigns, loadSignSheet } from '../signs/signTexture';
import { Daylight } from '../sky/daylight';
import { createSurfaces } from '../textures/surfaceTexture';
import type { Nursery } from '../trees/growTrees';
import { TreeField } from '../trees/treeField';
import type { TreeUniforms } from '../trees/treeMaterials';
import { ChunkMesh } from './chunkMesh';
import { type CityUniforms, createCityMaterial, createDepthMaterial, setLite } from './cityMaterial';
import { CoveredChunks } from './coveredChunks';
import { PropField } from './propField';
import type { PropUniforms } from './propMaterial';
import type { ReadyChunk } from './readyChunk';
import { SignalField } from './signalField';

/** Kabut penuh sebelum tepi chunk terjauh, supaya chunk tidak terlihat muncul. */
const FOG_MARGIN_M = 12;
/** Kabut dihitung dari kedalaman, jadi tepi layar baru tertutup sedikit lebih jauh. */
const BEYOND_FOG = 1.2;
/** Bayangan daun palsu mulai di tempat bayangan sungguhan memudar. */
const REAL_SHADE_M = { city: [60, 78], cascade: [120, 146] } as const;
const LEAF_SHADE = 0.8;

export class CityScene extends Daylight {
  private readonly uniforms: CityUniforms & PropUniforms & TreeUniforms = {
    uGrounding: { value: 1 },
    uAsphalt: { value: 1 },
    uSheen: { value: 1 },
    uLamps: { value: 0 },
    uToLight: { value: this.toLight },
    uSurfaces: this.surfaces,
    uSigns: { value: createBlankSigns() },
    uTime: this.time,
    uSway: { value: 1 },
    uFogFar: { value: 1 },
    uHalos: { value: 1 },
    uEye: { value: new Vector3() },
    uTreeFar: { value: new Vector2(1, 2) },
    uShade: { value: new Vector3() },
    uToShine: { value: this.toShine },
    uShine: { value: 1 },
    uRim: { value: 1 },
  };
  private readonly material = createCityMaterial(this.uniforms);
  private readonly depthOnly = createDepthMaterial();
  private readonly meshes = new Map<string, ChunkMesh>();
  private readonly covered = new CoveredChunks();
  private readonly solids: SolidGrid;
  private readonly rough: RoughRoad;
  private readonly trees: TreeField;
  private readonly props: PropField;
  private readonly signals: SignalField;
  private seconds = 0;

  constructor(
    readHours: () => number,
    lights: readonly SignalLight[],
    solids: SolidGrid,
    rough: RoughRoad,
    models: ReadonlyMap<string, BakedModel>,
  ) {
    super(readHours);
    this.rough = rough;
    this.solids = solids;
    this.trees = new TreeField(this.scene, this.uniforms);
    this.props = new PropField(this.scene, this.uniforms, solids, this.trees, models);
    this.signals = new SignalField(this.scene, this.props.solid, solids, lights, this.uniforms);
    void this.loadSurfaces();
  }

  private async loadSurfaces(): Promise<void> {
    const { texture, tookMs } = await createSurfaces();
    this.surfaces.value = texture;
    this.hasSurfaces = true;
    this.surfacesMs = Math.round(tookMs);
  }

  async loadSigns(): Promise<void> {
    this.uniforms.uSigns.value = await loadSignSheet();
  }

  growTrees(nursery: Nursery): void {
    this.trees.use(nursery);
    this.treesMs = Math.round(nursery.tookMs);
    this.setTreeDetail();
  }

  private setTreeDetail(): void {
    const { treeFullM, treeSimpleM } = this.quality;
    this.trees.setDetail(treeFullM, treeSimpleM, this.castsShadow);
  }

  /** Jam sim untuk giliran lampu merah. */
  setClock(seconds: number): void {
    this.seconds = seconds;
  }

  override setQuality(quality: Quality): void {
    super.setQuality(quality);
    setLite(this.material, quality.lite && this.effects.lite);
    for (const mesh of this.meshes.values()) mesh.castShadow = this.castsShadow;
    this.setTreeDetail();
  }

  add(key: string, chunk: ReadyChunk): void {
    const mesh = new ChunkMesh(chunk, this.material, this.depthOnly);
    mesh.castShadow = this.castsShadow;
    this.meshes.set(key, mesh);
    this.scene.add(mesh);
    this.covered.add(key, chunk.cover);
    this.props.add(key, chunk);
    this.rough.add(key, readBumps(chunk.bumps, chunk.cx, chunk.cy));
  }

  remove(key: string): void {
    const mesh = this.meshes.get(key);
    if (!mesh) return;
    mesh.geometry.dispose();
    this.scene.remove(mesh);
    this.meshes.delete(key);
    this.covered.delete(key);
    this.props.remove(key);
    this.rough.remove(key);
  }

  override update(camera: PerspectiveCamera, focus: GroundFocus, dt: number): void {
    super.update(camera, focus, dt);
    const { uniforms, effects, quality } = this;
    uniforms.uGrounding.value = Number(effects.grounding);
    uniforms.uAsphalt.value = Number(effects.asphalt && this.hasSurfaces);
    uniforms.uSheen.value = Number(effects.sheen && quality.sheen);
    uniforms.uShine.value = Number(effects.gloss && quality.sheen);
    uniforms.uRim.value = Number(effects.rim);
    uniforms.uHalos.value = Number(effects.halos);
    uniforms.uSway.value = Number(effects.sway && quality.sway);
    uniforms.uLamps.value = this.lamps;
    uniforms.uFogFar.value = this.fogFarM;
    uniforms.uEye.value.copy(camera.position);
    const hiddenM = this.fogFarM * BEYOND_FOG;
    this.showChunks(camera.position, hiddenM);
    this.updateLeafShade();
    this.solids.forEachMoved(this.move);
    this.signals.update(this.seconds);
    this.props.update(this.lamps > 0, camera.position, hiddenM, quality.propsM);
    this.trees.update(effects.covered ? this.covered.horizon : null);
  }

  /** Yang di balik kabut atau di balik gedung tidak digambar. */
  private showChunks(eye: Vector3, hiddenM: number): void {
    const { covered, effects, quality } = this;
    const isDepthFirst = quality.depthFirst && effects.depthFirst;
    if (effects.covered) covered.look(eye, this.toLight, quality.shadow);
    for (const [key, mesh] of this.meshes) {
      mesh.visible = mesh.gapFrom(eye) < hiddenM && !(effects.covered && covered.isHidden(key));
      if (mesh.visible) mesh.show(eye, quality.partsM, isDepthFirst);
    }
  }

  /** Pekatnya mengikuti bagian cahaya matahari yang memang tertahan daun. */
  private updateLeafShade(): void {
    const direct = this.sun.intensity * Math.max(0, this.toLight.y);
    const share = this.effects.leafShade ? (LEAF_SHADE * direct) / (direct + this.sky.intensity) : 0;
    const { shadow } = this.quality;
    const isReal = this.effects.shadow && (shadow === 'city' || shadow === 'cascade');
    const [from, to] = isReal ? REAL_SHADE_M[shadow] : [-2, -1];
    this.uniforms.uShade.value.set(from, to, share);
  }

  private readonly move = (solid: Solid): void => {
    if (solid.kind === 'trafficLight') this.signals.move(solid);
    else this.props.move(solid);
  };

  protected override get fogFarM(): number {
    const { fogFarM, chunkRadius } = this.quality;
    return Math.min(fogFarM, chunkRadius * CHUNK_SIZE_M - FOG_MARGIN_M);
  }

  private get castsShadow(): boolean {
    return this.quality.shadow === 'city' || this.quality.shadow === 'cascade';
  }
}
