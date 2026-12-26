import type { RoadClass } from '../../src/world/mapFormat';
import type { AreaBuild } from './assembleArea';
import { distance, lerpPoint } from './geometry';
import type { Point } from './project';
import type { RoadEdge } from './roads';

const NAMED: ReadonlySet<RoadClass> = new Set(['trunk', 'primary', 'secondary', 'tertiary']);
const COLORS = { fuel: '#1f5fbf', repair: '#c8372d', landmark: '#0a6847', start: '#1b2229' } as const;

const number = (value: number) => value.toFixed(1);
const xy = ([x, y]: Point) => `${number(x)} ${number(-y)}`;
const closed = (rings: readonly Point[][]) => rings.map((ring) => `M${ring.map(xy).join('L')}Z`).join('');
const escapeXml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function roadNames(edges: readonly RoadEdge[]): string {
  const longest = new Map<string, { a: Point; b: Point; length: number }>();
  for (const { name, cls, points } of edges) {
    if (!name || !NAMED.has(cls)) continue;
    points.slice(1).forEach((b, i) => {
      const a = points[i]!;
      const length = distance(a, b);
      if (length > (longest.get(name)?.length ?? 0)) longest.set(name, { a, b, length });
    });
  }
  return [...longest]
    .map(([name, { a, b }]) => {
      const [x, y] = lerpPoint(a, b, 0.5);
      const angle = (-Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
      const upright = Math.abs(angle) > 90 ? angle + 180 : angle;
      const turn = `translate(${xy([x, y])}) rotate(${number(upright)})`;
      return `<text transform="${turn}" y="5" class="road">${escapeXml(name.replace('Jalan ', 'Jl. '))}</text>`;
    })
    .join('');
}

const spot = (x: number, y: number, name: string, color: string) =>
  `<g transform="translate(${xy([x, y])})"><circle r="11" fill="${color}" stroke="#fff" stroke-width="3"/>` +
  `<text x="16" y="6" class="spot" fill="${color}">${escapeXml(name)}</text></g>`;

export function renderPreview({
  manifest,
  zone,
  graph,
  buildings,
  blocked,
  water,
  decks,
  parks,
  walls,
}: AreaBuild): string {
  const width = zone.maxX - zone.minX;
  const height = zone.maxY - zone.minY;
  const { bounds, landmarks, places, start } = manifest;
  const road = ({ points, width: thickness }: RoadEdge) =>
    `<path d="M${points.map(xy).join('L')}" stroke-width="${number(thickness)}"/>`;
  const frame: Point[] = [
    [bounds.minX, bounds.minY],
    [bounds.maxX, bounds.minY],
    [bounds.maxX, bounds.maxY],
    [bounds.minX, bounds.maxY],
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width)}" height="${Math.round(height)}" viewBox="${number(zone.minX)} ${number(-zone.maxY)} ${number(width)} ${number(height)}">
<style>text{font-family:sans-serif;paint-order:stroke;stroke:#fff;stroke-width:4px}.road{font-size:15px;text-anchor:middle}.spot{font-size:18px;font-weight:700}</style>
<rect x="${number(zone.minX)}" y="${number(-zone.maxY)}" width="${number(width)}" height="${number(height)}" fill="#dfe5cf"/>
<path d="${parks.map(({ rings }) => closed(rings)).join('')}" fill="#a9cc8b"/>
<path d="${water.map(({ rings }) => closed(rings)).join('')}" fill="#6fb0c4" fill-rule="evenodd"/>
<path d="${decks.map(({ area }) => closed(area.rings)).join('')}" fill="#e2dccd" stroke="#c44f42"/>
<g fill="none" stroke="#8a9098" stroke-linecap="round" stroke-linejoin="round">${graph.edges.map(road).join('')}</g>
<path d="${buildings.map(({ rings }) => closed(rings)).join('')}" fill="#d8b48c" fill-rule="evenodd"/>
<path d="${blocked.map(({ rings }) => closed(rings)).join('')}" fill="none" stroke="#c8372d" stroke-width="1.5" stroke-dasharray="4 3"/>
<path d="${landmarks.map(({ outlines }) => closed(outlines)).join('')}" fill="#ffc233" stroke="#0a6847" stroke-width="2"/>
<path d="${walls.map(([a, b]) => `M${xy(a)}L${xy(b)}`).join('')}" fill="none" stroke="#6b3f1d" stroke-width="0.6"/>
<path d="${closed([frame])}" fill="none" stroke="#1b2229" stroke-width="3" stroke-dasharray="12 8"/>
${roadNames(graph.edges)}
${places.map(({ x, y, name, kind }) => spot(x, y, name, COLORS[kind])).join('')}
${landmarks.map(({ x, y, name }) => spot(x, y, name, COLORS.landmark)).join('')}
${start ? spot(start.x, start.y, 'Mulai', COLORS.start) : ''}
</svg>
`;
}
