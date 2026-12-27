import type { Goal } from '../../world/placeSearch';
import icons from './placeIcons.json';

export type Marked = Pick<Goal, 'kind' | 'isLandmark'>;
type Tone = 'sign' | 'lamp' | 'route' | 'ink';

export const ICON_BOX = 15;
/** Sama dengan warna di `tokens.css`. Kanvas tidak bisa membaca variabel CSS. */
const TONES: Record<Tone, { fill: string; glyph: string }> = {
  sign: { fill: '#0a6847', glyph: '#ffffff' },
  lamp: { fill: '#ffc233', glyph: '#1b2229' },
  route: { fill: '#1f5fbf', glyph: '#ffffff' },
  ink: { fill: '#1b2229', glyph: '#ffffff' },
};
const TONE_OF: Partial<Record<Goal['kind'], Tone>> = {
  landmark: 'sign',
  monument: 'sign',
  museum: 'sign',
  park: 'sign',
  fuel: 'lamp',
  street: 'route',
};

export const toneOf = ({ kind, isLandmark }: Marked) => TONES[isLandmark ? 'sign' : (TONE_OF[kind] ?? 'ink')];
export const labelOf = ({ kind }: Marked): string => icons[kind].label;
export const pathOf = ({ kind }: Marked): string => icons[kind].path;
