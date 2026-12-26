import { describe, expect, it } from 'vitest';
import { type Road, RoadIndex } from './roadIndex';

const road = (name: string, width: number, points: number[]): Road => ({
  name,
  cls: 'secondary',
  width,
  lanes: 2,
  oneway: false,
  bridge: false,
  from: 0,
  to: 1,
  points,
});

describe('RoadIndex', () => {
  const index = new RoadIndex([
    road('Jl. Lurus', 10, [0, 0, 100, 0, 200, 0]),
    road('Jl. Jauh', 6, [0, 900, 100, 900]),
  ]);

  it('menemukan jalan, posisi di sepanjangnya, dan permukaannya', () => {
    expect(index.nearest(130, 3)).toMatchObject({
      road: { name: 'Jl. Lurus' },
      distance: 3,
      along: 130,
      x: 130,
      yaw: 0,
    });
    expect(index.nearest(50, 700)?.road.name).toBe('Jl. Jauh');
    expect([4, 7, 8].map((y) => index.surfaceAt(50, y))).toEqual(['asphalt', 'paving', 'dirt']);
  });

  it('mengembalikan null kalau peta tidak punya jalan', () => {
    const empty = new RoadIndex([]);
    expect(empty.nearest(0, 0)).toBeNull();
    expect(empty.surfaceAt(0, 0)).toBe('dirt');
  });
});
