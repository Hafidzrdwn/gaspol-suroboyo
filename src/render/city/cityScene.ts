import { BufferAttribute, BufferGeometry, type Fog, Mesh, type PerspectiveCamera } from 'three';
import type { DecodedChunk } from '../../world/decodeChunk';
import { CHUNK_SIZE_M, chunkCenter } from '../../world/mapFormat';
import { chunkMatrix } from '../coords';
import { createAfternoon, SKY } from '../sky/afternoon';
import { createSkyDome } from '../sky/skyDome';
import type { WorldScene } from '../worldScene';
import { type CityUniforms, createCityMaterial } from './cityMaterial';
import { packChunk } from './packChunk';
import { PropField } from './propField';

/** Kabut penuh sebelum tepi chunk terjauh, supaya chunk tidak terlihat muncul. */
const FOG_MARGIN_M = 12;
const FOG_NEAR_SHARE = 0.22;
const NO_FOG_M = 1e6;

export class CityScene implements WorldScene {
  readonly scene;
  readonly sun;
  readonly sky;
  readonly uniforms: CityUniforms = { uGrounding: { value: 1 }, uAsphalt: { value: 1 } };
  private readonly fog: Fog;
  private readonly dome: Mesh;
  private readonly material = createCityMaterial(this.uniforms);
  private readonly meshes = new Map<string, Mesh>();
  private readonly props: PropField;

  constructor(chunkRadius: number) {
    const base = createAfternoon(0, 1);
    this.scene = base.scene;
    this.sun = base.sun;
    this.sky = base.sky;
    this.fog = base.fog;
    this.dome = createSkyDome(SKY.top, SKY.bottom, SKY.sun, base.sun.position);
    this.props = new PropField(this.scene);
    this.scene.add(this.dome);
    this.setFog(chunkRadius);
  }

  /** Radius 0 mematikan kabut. */
  setFog(chunkRadius: number): void {
    const far = chunkRadius * CHUNK_SIZE_M - FOG_MARGIN_M;
    this.fog.near = chunkRadius > 0 ? far * FOG_NEAR_SHARE : NO_FOG_M;
    this.fog.far = chunkRadius > 0 ? far : NO_FOG_M * 2;
  }

  add(key: string, chunk: DecodedChunk): void {
    const { position, normal, detail, index } = packChunk(chunk);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 4));
    geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
    geometry.setAttribute('detail', new BufferAttribute(detail, 4));
    geometry.setIndex(new BufferAttribute(index, 1));
    const mesh = new Mesh(geometry, this.material);
    mesh.matrixAutoUpdate = false;
    chunkMatrix(mesh.matrix, chunkCenter(chunk.cx), chunkCenter(chunk.cy));
    this.meshes.set(key, mesh);
    this.scene.add(mesh);
    this.props.add(key, chunk);
  }

  remove(key: string): void {
    const mesh = this.meshes.get(key);
    if (!mesh) return;
    mesh.geometry.dispose();
    this.scene.remove(mesh);
    this.meshes.delete(key);
    this.props.remove(key);
  }

  update(camera: PerspectiveCamera): void {
    this.dome.position.copy(camera.position);
    this.props.flush();
  }
}
