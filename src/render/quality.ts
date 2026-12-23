export type QualityTier = 'low' | 'medium' | 'high';

export interface Quality {
  chunkRadius: number;
  maxPixelRatio: number;
}

export const QUALITY: Record<QualityTier, Quality> = {
  low: { chunkRadius: 1, maxPixelRatio: 1 },
  medium: { chunkRadius: 2, maxPixelRatio: 1.5 },
  high: { chunkRadius: 3, maxPixelRatio: 2 },
};

export const startingTier = (): QualityTier => (matchMedia('(pointer: coarse)').matches ? 'medium' : 'high');
