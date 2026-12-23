import {
  type BufferGeometry,
  Color,
  ConeGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  RingGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { worldClock } from '../../game/worldClock';
import { Daylight } from '../../render/sky/daylight';
import { box } from '../../render/vehicles/shapes';
import {
  BEND,
  BUILDINGS,
  CONES,
  DIRT,
  LAB_HALF_M,
  NORTH_END_Y,
  PAVING,
  ROAD_WIDTH_M,
  STRAIGHT,
  type Zone,
} from './labLayout';

const COLORS = {
  pad: '#6d7178',
  line: '#7c8188',
  road: '#4a4e54',
  mark: '#f3efe4',
  paving: '#b9b2a6',
} as const;
const GRID_EVERY_M = 10;
const LEVEL_M = { zone: 0.004, line: 0.008, road: 0.012, mark: 0.016 } as const;
const BUILDING_HEIGHT_M = 6;
const FENCE_HEIGHT_M = 1.2;

function tinted(geometry: BufferGeometry, color: string): BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  plain.deleteAttribute('uv');
  const { r, g, b } = new Color(color);
  const count = plain.getAttribute('position').count;
  const colors = Array.from({ length: count }, () => [r, g, b]).flat();
  return plain.setAttribute('color', new Float32BufferAttribute(colors, 3));
}

const flat = ({ minX, minY, maxX, maxY }: Zone, level: number, color: string) =>
  tinted(
    new PlaneGeometry(maxX - minX, maxY - minY)
      .rotateX(-Math.PI / 2)
      .translate((minX + maxX) / 2, level, -(minY + maxY) / 2),
    color,
  );
const strip = (x: number, y: number, length: number, width: number, level: number, color: string) =>
  flat(
    { minX: x - length / 2, maxX: x + length / 2, minY: y - width / 2, maxY: y + width / 2 },
    level,
    color,
  );
const block = ({ minX, minY, maxX, maxY }: Zone, height: number, color: string) =>
  tinted(box([maxX - minX, height, maxY - minY], [(minX + maxX) / 2, height / 2, -(minY + maxY) / 2]), color);

function groundParts(): BufferGeometry[] {
  const size = LAB_HALF_M * 2;
  const field: Zone = { minX: -LAB_HALF_M, minY: -LAB_HALF_M, maxX: LAB_HALF_M, maxY: LAB_HALF_M };
  const parts = [
    flat(field, 0, COLORS.pad),
    flat(PAVING, LEVEL_M.zone, COLORS.paving),
    flat(DIRT, LEVEL_M.zone, '#8a6f4e'),
  ];
  for (let at = -LAB_HALF_M; at <= LAB_HALF_M; at += GRID_EVERY_M) {
    parts.push(
      strip(at, 0, 0.08, size, LEVEL_M.line, COLORS.line),
      strip(0, at, size, 0.08, LEVEL_M.line, COLORS.line),
    );
  }
  return parts;
}

function roadParts(): BufferGeometry[] {
  const { fromX, toX, y } = STRAIGHT;
  const half = ROAD_WIDTH_M / 2;
  const eastX = BEND.x + BEND.radius;
  const arc = (inner: number, outer: number, level: number, color: string) =>
    tinted(
      new RingGeometry(inner, outer, 24, 1, -Math.PI / 2, Math.PI / 2)
        .rotateX(-Math.PI / 2)
        .translate(BEND.x, level, -BEND.y),
      color,
    );
  const northLength = NORTH_END_Y - BEND.y;
  const parts = [
    strip((fromX + toX) / 2, y, toX - fromX, ROAD_WIDTH_M, LEVEL_M.road, COLORS.road),
    strip(eastX, BEND.y + northLength / 2, ROAD_WIDTH_M, northLength, LEVEL_M.road, COLORS.road),
    arc(BEND.radius - half, BEND.radius + half, LEVEL_M.road, COLORS.road),
    arc(BEND.radius - 0.07, BEND.radius + 0.07, LEVEL_M.mark, COLORS.mark),
  ];
  for (let x = fromX + 2; x < toX; x += 8) parts.push(strip(x, y, 3, 0.14, LEVEL_M.mark, COLORS.mark));
  for (let n = BEND.y + 2; n < NORTH_END_Y; n += 8)
    parts.push(strip(eastX, n, 0.14, 3, LEVEL_M.mark, COLORS.mark));
  // Garis melintang tiap 50 m untuk mengukur jarak rem.
  for (let x = fromX; x <= toX; x += 50)
    parts.push(strip(x, y, 0.4, ROAD_WIDTH_M, LEVEL_M.mark, COLORS.mark));
  return parts;
}

function solidParts(): BufferGeometry[] {
  const edge = LAB_HALF_M + 0.3;
  const fences: Zone[] = [
    { minX: -edge, maxX: edge, minY: -edge, maxY: -LAB_HALF_M },
    { minX: -edge, maxX: edge, minY: LAB_HALF_M, maxY: edge },
    { minX: -edge, maxX: -LAB_HALF_M, minY: -edge, maxY: edge },
    { minX: LAB_HALF_M, maxX: edge, minY: -edge, maxY: edge },
  ];
  const cones = CONES.map(([x, y]) =>
    tinted(new ConeGeometry(0.2, 0.7, 10).translate(x, 0.35, -y), '#e8662a'),
  );
  return [
    ...BUILDINGS.map((zone) => block(zone, BUILDING_HEIGHT_M, '#e9d2b0')),
    ...fences.map((zone) => block(zone, FENCE_HEIGHT_M, '#c44f42')),
    ...cones,
  ];
}

/** Lapangan uji, seluruhnya satu mesh. */
export function buildLabScene(): Daylight {
  const world = new Daylight(() => worldClock.hours());
  const geometry = mergeGeometries([...groundParts(), ...roadParts(), ...solidParts()]);
  const mesh = new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = mesh.receiveShadow = true;
  world.scene.add(mesh);
  return world;
}
