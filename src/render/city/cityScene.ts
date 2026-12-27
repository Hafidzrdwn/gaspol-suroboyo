import type { PerspectiveCamera, Vector3 } from 'three';
import type { RoughRoad } from '../../sim/roughRoad';
import type { Solid, SolidGrid } from '../../sim/solidProps';
import { readBumps } from '../../world/bumps';
import { CHUNK_SIZE_M } from '../../world/mapFormat';
import type { SignalLight } from '../../world/mapLoader';
import type { BakedModel } from '../../world/modelLoader';
import { Motes } from '../effects/motes';
import type { GroundFocus } from '../motion';
import type { Quality } from '../quality';
import type { View } from '../renderer';
import { loadSignSheet } from '../signs/signTexture';
import { Daylight } from '../sky/daylight';
import { createSurfaces } from '../textures/surfaceTexture';
import type { Nursery } from '../trees/growTrees';
import { TreeField } from '../trees/treeField';
import { RiverSurface } from '../water/riverSurface';
import { ChunkMesh } from './chunkMesh';
import { createCityMaterial, createDepthMaterial, setLite } from './cityMaterial';
import { castsShadow, createSceneUniforms, refreshLeafShade, refreshSceneUniforms } from './cityUniforms';
import { CoveredChunks } from './coveredChunks';
import { PropField } from './propField';
import type { ReadyChunk } from './readyChunk';
import { SignalField } from './signalField';

/** Kabut penuh sebelum tepi chunk terjauh, supaya chunk tidak terlihat muncul. */
const FOG_MARGIN_M = 12;
/** Kabut dihitung dari kedalaman, jadi tepi layar baru tertutup sedikit lebih jauh. */
const BEYOND_FOG = 1.2;
/** Pantulan di Kalimas hanya memuat chunk sedekat ini, tanpa ornamen kecilnya. */
const MIRRORED_M = 120;

export class CityScene extends Daylight {
  private readonly uniforms = createSceneUniforms({
    uToLight: { value: this.toLight },
    uSurfaces: this.surfaces,
    uTime: this.time,
    uToShine: { value: this.toShine },
  });
  private readonly material = createCityMaterial(this.uniforms);
  private readonly depthOnly = createDepthMaterial();
  private readonly meshes = new Map<string, ChunkMesh>();
  private readonly covered = new CoveredChunks();
  private readonly solids: SolidGrid;
  private readonly rough: RoughRoad;
  private readonly trees: TreeField;
  private readonly props: PropField;
  private readonly signals: SignalField;
  private readonly river: RiverSurface;
  private readonly motes = new Motes(this.time);
  private signalSeconds = 0;

  constructor(
    readHours: () => number,
    readTemperature: () => number,
    lights: readonly SignalLight[],
    solids: SolidGrid,
    rough: RoughRoad,
    models: ReadonlyMap<string, BakedModel>,
  ) {
    super(readHours, readTemperature);
    this.rough = rough;
    this.solids = solids;
    this.trees = new TreeField(this.scene, this.uniforms);
    this.props = new PropField(this.scene, this.uniforms, solids, this.trees, models);
    this.signals = new SignalField(this.scene, this.props.solid, solids, lights, this.uniforms);
    this.river = new RiverSurface(this.scene, this.uniforms);
    this.scene.add(this.motes.points);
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
    this.trees.setDetail(treeFullM, treeSimpleM, castsShadow(this.quality));
  }

  /** Jam sim untuk giliran lampu merah. */
  setClock(seconds: number): void {
    this.signalSeconds = seconds;
  }

  override setQuality(quality: Quality): void {
    super.setQuality(quality);
    setLite(this.material, quality.lite && this.effects.lite);
    for (const mesh of this.meshes.values()) mesh.castShadow = castsShadow(quality);
    this.setTreeDetail();
  }

  add(key: string, chunk: ReadyChunk): void {
    const mesh = new ChunkMesh(chunk, this.material, this.depthOnly);
    mesh.castShadow = castsShadow(this.quality);
    this.meshes.set(key, mesh);
    this.scene.add(mesh);
    this.covered.add(key, chunk.cover);
    if (chunk.water) this.river.add(mesh, chunk.water);
    this.props.add(key, chunk);
    this.rough.add(key, readBumps(chunk.bumps, chunk.cx, chunk.cy));
  }

  remove(key: string): void {
    const mesh = this.meshes.get(key);
    if (!mesh) return;
    mesh.geometry.dispose();
    this.river.remove(mesh);
    this.scene.remove(mesh);
    this.meshes.delete(key);
    this.covered.delete(key);
    this.props.remove(key);
    this.rough.remove(key);
  }

  override update(camera: PerspectiveCamera, focus: GroundFocus, dt: number): void {
    super.update(camera, focus, dt);
    const { uniforms, effects, quality } = this;
    refreshSceneUniforms(uniforms, this, quality, this.hasSurfaces);
    uniforms.uFogFar.value = this.fogFarM;
    uniforms.uEye.value.copy(camera.position);
    const hiddenM = this.fogFarM * BEYOND_FOG;
    this.showChunks(camera.position, hiddenM);
    refreshLeafShade(uniforms, this, quality);
    this.solids.forEachMoved(this.move);
    this.signals.update(this.signalSeconds);
    this.props.update(effects.lampMap ? this.lamps : 0, camera.position, hiddenM, quality.propsM, dt);
    this.trees.update(effects.covered ? this.covered.horizon : null);
    this.river.update(this);
    this.motes.update(this, quality.dust);
    this.isShaded = this.trees.isShading || this.isBehindRoof();
  }

  override lampAt(x: number, y: number): number {
    return this.effects.lampMap ? this.props.lamps.lightAt(x, y) * this.lamps : 0;
  }

  private isBehindRoof(): boolean {
    const { x, y, z } = this.toLight;
    return this.effects.covered && this.covered.horizon.covers(x, -z, y / Math.max(Math.hypot(x, z), 0.01));
  }

  override mirrorWater(view: View, dt: number): void {
    const { river, quality, effects, scene, isOddFrame } = this;
    const isOn = quality.waterMirror && effects.waterMirror;
    if (!isOn || !river.isNear(view.camera)) {
      river.rest(!isOn);
      return;
    }
    this.sketch(() => river.reflect(view, scene, isOddFrame, dt), MIRRORED_M);
  }

  /** Gambarnya kecil, jadi pohon cukup gambar datar dan ornamen dilewati. Hanya chunk sampai `withinM`. */
  override sketch(draw: () => void, withinM = Number.POSITIVE_INFINITY): void {
    const eye = this.uniforms.uEye.value;
    // Berlaku sampai `showChunks` di frame berikutnya.
    for (const mesh of this.meshes.values()) {
      mesh.visible &&= mesh.gapFrom(eye) < withinM;
      mesh.show(eye, 0, false);
    }
    this.trees.setFlat(true);
    draw();
    this.trees.setFlat(false);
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

  private readonly move = (solid: Solid): void => {
    if (solid.kind === 'trafficLight') this.signals.move(solid);
    else this.props.move(solid);
  };

  protected override get fogFarM(): number {
    const { fogFarM, chunkRadius } = this.quality;
    return Math.min(fogFarM, chunkRadius * CHUNK_SIZE_M - FOG_MARGIN_M);
  }
}
