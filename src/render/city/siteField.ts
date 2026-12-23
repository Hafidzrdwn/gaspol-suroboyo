import { InstancedMesh, type Material, Matrix4, type Scene } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PlaceKind } from '../../sim/services';
import type { Site } from '../../world/placeSites';
import { placementMatrix } from '../coords';
import { fuelStation } from './fuelStation';
import { workshop } from './workshop';

const SHAPES = { fuel: fuelStation, repair: workshop } as const;

/** Semua SPBU satu draw call, semua bengkel satu lagi. */
export function addSiteMeshes(scene: Scene, sites: readonly Site[], material: Material): InstancedMesh[] {
  const matrix = new Matrix4();
  return (Object.keys(SHAPES) as PlaceKind[]).map((kind) => {
    const placed = sites.filter((site) => site.kind === kind);
    const mesh = new InstancedMesh(mergeGeometries(SHAPES[kind]()), material, placed.length);
    for (const [i, { x, y, yaw }] of placed.entries())
      mesh.setMatrixAt(i, placementMatrix(matrix, x, y, yaw, 1));
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  });
}
