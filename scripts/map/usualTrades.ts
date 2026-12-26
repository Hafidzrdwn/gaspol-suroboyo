import type { FacadeKind } from '../../src/world/facades';
import type { Trade } from './shopTrades';

const STREET_TRADES: readonly Trade[] = [
  'food',
  'food',
  'food',
  'cafe',
  'store',
  'store',
  'health',
  'fashion',
  'fashion',
  'tech',
  'motor',
  'motor',
  'build',
  'print',
  'beauty',
  'gold',
  'bakery',
  'school',
];
/** Usaha yang dipilih kalau OSM tidak mencatat apa pun di gedung itu. */
export const USUAL: Record<FacadeKind, readonly Trade[]> = {
  house: ['home'],
  oldShop: STREET_TRADES,
  newShop: [...STREET_TRADES, 'fastfood', 'bank', 'office'],
  colonial: ['cafe', 'cafe', 'food', 'bakery', 'fashion', 'bank', 'gold'],
  artDeco: ['cafe', 'fashion', 'office', 'bank', 'food', 'gold'],
  office: ['office', 'office', 'bank'],
  glassTower: ['office', 'bank'],
  banded: ['bank', 'office'],
  mall: ['mall'],
  terrace: ['office'],
  finned: ['office', 'office', 'bank'],
  veranda: ['home'],
  mosque: ['home'],
  hotel: ['hotel'],
  warehouse: ['motor', 'build', 'print'],
  minimart: ['store'],
  fastfood: ['fastfood'],
  cafe: ['cafe'],
};
