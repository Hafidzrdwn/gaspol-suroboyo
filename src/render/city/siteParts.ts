import type { BufferGeometry } from 'three';
import type { PlaceKind } from '../../sim/services';
import { SITE_SETBACK_M, SITE_SIZE } from '../../world/placeSites';
import { box, rod } from '../vehicles/shapes';
import { painted } from './propShapes';

const PAVING = '#b3aea4';
const POLE = '#5d666d';
const SYMBOL = '#fff8e8';
const PAVING_THICK_M = 0.2;
/** Di antara trotoar dan aspal, supaya keduanya tidak berkedip. */
const PAVING_TOP_M = 0.012;

/** Lantai dari belakang petak sampai tepi aspal. */
export function apron(kind: PlaceKind): BufferGeometry[] {
  const { depth, width } = SITE_SIZE[kind];
  const y = PAVING_TOP_M - PAVING_THICK_M / 2;
  return [painted(box([depth + SITE_SETBACK_M, PAVING_THICK_M, width], [SITE_SETBACK_M / 2, y, 0]), PAVING)];
}

/** Papan di tepi jalan. Lambangnya tembus ke dua sisi, jadi terbaca dari kedua arah. */
export function roadsideSign(kind: PlaceKind, color: string, symbol: BufferGeometry): BufferGeometry[] {
  const { depth, width } = SITE_SIZE[kind];
  const [x, z] = [depth / 2 + SITE_SETBACK_M / 2, 0.4 - width / 2];
  return [
    painted(rod([x, 0, z], [x, 3.2, z], 0.08, 0.08, 6), POLE),
    painted(box([1.6, 1.7, 0.24], [x, 3.9, z]), color, color, 0.5),
    painted(symbol.translate(x, 3.9, z), SYMBOL, SYMBOL, 1.2),
  ];
}
