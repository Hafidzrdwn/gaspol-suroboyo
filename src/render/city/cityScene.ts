import { BufferAttribute, BufferGeometry, type InstancedMesh, Mesh, type PerspectiveCamera } from 'three';
import type { Solid, SolidGrid } from '../../sim/solidProps';
import type { DecodedChunk } from '../../world/decodeChunk';
import { CHUNK_SIZE_M, chunkCenter } from '../../world/mapFormat';
import type { SignalLight } from '../../world/mapLoader';
import { isInSite, type Site } from '../../world/placeSites';
import { chunkMatrix } from '../coords';
import type { GroundFocus } from '../motion';
import type { Quality } from '../quality';
import { Daylight } from '../sky/daylight';
import { createBlankSurfaces, createSurfaces } from '../textures/surfaceTexture';
import { type CityUniforms, createCityMaterial } from './cityMaterial';
import { openDriveways } from './driveways';
import { packChunk } from './packChunk';
import { PropField } from './propField';
import type { PropUniforms } from './propMaterial';
import { SignalField } from './signalField';
import { addSiteMeshes } from './siteField';

/** Kabut penuh sebelum tepi chunk terjauh, supaya chunk tidak terlihat muncul. */
const FOG_MARGIN_M = 12;
/** Tajuk pohon di luar petak masih bisa menembus kanopi. */
const TREE_REACH_M = 1.8;

export class CityScene extends Daylight {
  private readonly uniforms: CityUniforms & PropUniforms = {
    uGrounding: { value: 1 },
    uAsphalt: { value: 1 },
    uSheen: { value: 1 },
    uLamps: { value: 0 },
    uSkyTop: { value: this.colors.top },
    uSkyBottom: { value: this.colors.bottom },
    uLight: { value: this.colors.light },
    uToLight: { value: this.toLight },
    uSurfaces: { value: createBlankSurfaces() },
    uTime: { value: 0 },
    uSway: { value: 1 },
    uFogFar: { value: 1 },
  };
  private readonly material = createCityMaterial(this.uniforms);
  private readonly meshes = new Map<string, Mesh>();
  private readonly solids: SolidGrid;
  private readonly props: PropField;
  private readonly signals: SignalField;
  private seconds = 0;
  private hasSurfaces = false;
  private sites: readonly Site[] = [];
  private siteMeshes: InstancedMesh[] = [];

  constructor(readHours: () => number, lights: readonly SignalLight[], solids: SolidGrid) {
    super(readHours);
    this.solids = solids;
    this.props = new PropField(this.scene, this.uniforms, solids);
    this.signals = new SignalField(this.scene, this.props.solid, solids, lights);
    void this.loadSurfaces();
  }

  private async loadSurfaces(): Promise<void> {
    const { texture, tookMs } = await createSurfaces();
    this.uniforms.uSurfaces.value = texture;
    this.hasSurfaces = true;
    this.surfacesMs = Math.round(tookMs);
  }

  /** Jam sim untuk giliran lampu merah. */
  setClock(seconds: number): void {
    this.seconds = seconds;
  }

  override setQuality(quality: Quality): void {
    super.setQuality(quality);
    for (const mesh of [...this.meshes.values(), ...this.siteMeshes]) mesh.castShadow = this.castsShadow;
  }

  /** SPBU dan bengkel. Dipanggil sebelum chunk pertama, supaya petaknya bersih dari pohon. */
  addSites(sites: readonly Site[]): void {
    this.sites = sites;
    this.siteMeshes = addSiteMeshes(this.scene, sites, this.props.solid);
    this.props.isTaken = (x, y) => sites.some((site) => isInSite(site, x, y, TREE_REACH_M));
  }

  add(key: string, chunk: DecodedChunk): void {
    const { position, normal, detail, index } = packChunk(this.withDriveways(chunk));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 4));
    geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
    geometry.setAttribute('detail', new BufferAttribute(detail, 4));
    geometry.setIndex(new BufferAttribute(index, 1));
    const mesh = new Mesh(geometry, this.material);
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    mesh.castShadow = this.castsShadow;
    chunkMatrix(mesh.matrix, chunkCenter(chunk.cx), chunkCenter(chunk.cy));
    this.meshes.set(key, mesh);
    this.scene.add(mesh);
    this.props.add(key, chunk);
  }

  /** Trotoar tinggi dipotong di depan SPBU dan bengkel. */
  private withDriveways(chunk: DecodedChunk): DecodedChunk {
    const [cx, cy] = [chunkCenter(chunk.cx), chunkCenter(chunk.cy)];
    const near = this.sites.filter(({ x, y }) => Math.max(Math.abs(x - cx), Math.abs(y - cy)) < CHUNK_SIZE_M);
    if (near.length === 0) return chunk;
    const isOpen = (x: number, y: number) => near.some((site) => isInSite(site, cx + x / 100, cy + y / 100));
    return { ...chunk, meshes: chunk.meshes.map((mesh) => openDriveways(mesh, isOpen)) };
  }

  remove(key: string): void {
    const mesh = this.meshes.get(key);
    if (!mesh) return;
    mesh.geometry.dispose();
    this.scene.remove(mesh);
    this.meshes.delete(key);
    this.props.remove(key);
  }

  override update(camera: PerspectiveCamera, focus: GroundFocus, dt: number): void {
    super.update(camera, focus, dt);
    const { uniforms, effects, quality } = this;
    uniforms.uGrounding.value = Number(effects.grounding);
    uniforms.uAsphalt.value = Number(effects.asphalt && this.hasSurfaces);
    uniforms.uSheen.value = Number(effects.sheen && quality.sheen);
    uniforms.uSway.value = Number(effects.sway && quality.sway);
    uniforms.uLamps.value = this.lamps;
    uniforms.uFogFar.value = this.fogFarM;
    uniforms.uTime.value += dt;
    this.solids.forEachMoved(this.move);
    this.signals.update(this.seconds);
    this.props.update(this.lamps > 0);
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
    return this.quality.shadow === 'city';
  }
}
