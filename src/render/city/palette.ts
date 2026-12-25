import { Color } from 'three';

/** Urutannya mengikuti nomor `tint` di data peta. */
const PALETTE_HEX = [
  '#4A4E54',
  '#B9B2A6',
  '#F3EFE4',
  '#8FA36B',
  '#5F8F8A',
  '#F2E6CF',
  '#E9D2B0',
  '#D9E0DC',
  '#F0CFB6',
  '#C9D3D8',
  '#AEBCC4',
  '#DAD7CE',
  '#B5553C',
  '#9C4A38',
  '#7C6A5E',
  '#2F8F83',
  '#D9A441',
  '#C44F42',
  '#4F7F45',
  '#6E9A4C',
  '#8E8B82',
  '#8A7F76',
  '#B7B6B1',
  '#8C4B42',
  '#F2F2EE',
  '#A8A59C',
  '#BFD0B4',
  '#B7CBD6',
  '#E9D9AE',
  '#F4F1EA',
  '#D9793B',
  '#55606A',
] as const;

export const PALETTE = PALETTE_HEX.map((hex) => new Color(hex));
