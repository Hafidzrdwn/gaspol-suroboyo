import { afterAll, expect, test, vi } from 'vitest';
import { loadCityMap } from '../../src/world/mapLoader';
import { poseOnShore } from '../../src/world/roadPose';
import { buildFixture } from './fixture';
import { insideRings } from './geometry';

const build = buildFixture();
const json = (value: unknown) => Buffer.from(JSON.stringify(value));
const served = new Map<string, Uint8Array>([
  ['areas.json', json(['fixture'])],
  ['fixture/manifest.json', json(build.manifest)],
  ...[...build.files].map(([name, bytes]) => [`fixture/${name}`, bytes] as const),
]);
vi.stubGlobal('fetch', async (url: string) => {
  const bytes = served.get(url.replace('/map/', ''));
  return new Response(bytes as Uint8Array<ArrayBuffer>, { status: bytes ? 200 : 404 });
});
afterAll(() => vi.unstubAllGlobals());

test('yang tercebur selalu diangkat ke jalan di darat, tidak di dalam gedung atau di jembatan', async () => {
  const map = await loadCityMap(() => undefined);
  expect(map.river.holds(40, -105)).toBe(true);
  expect(map.river.holds(40, -60)).toBe(false);
  expect(map.river.hasDeck(0, -105)).toBe(true);
  for (let x = -170; x <= 170; x += 10) {
    const pose = poseOnShore(map, { x, y: -105, yaw: 0 })!;
    expect(map.river.holds(pose.x, pose.y)).toBe(false);
    expect(map.roads.nearest(pose.x, pose.y)?.clearance).toBeLessThanOrEqual(0);
    expect(map.roads.nearest(pose.x, pose.y)?.road.bridge).toBe(false);
    expect(build.buildings.some(({ rings }) => insideRings([pose.x, pose.y], rings))).toBe(false);
  }
});
