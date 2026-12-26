import { expect, test } from 'vitest';
import { firstChoice, judge, p90Of, type TierChoice, type TierRules } from './tierPicker';

const AUTO = { quality: 'auto', fps: 'auto' } as const;
const TITLE: TierRules = { ...AUTO, isTitle: true };
const DRIVING: TierRules = { ...AUTO, isTitle: false };

/** Sepuluh detik frame dengan beberapa sentakan pendek yang tidak boleh ikut menentukan. */
const frames = (ms: number) => Array.from({ length: 200 }, (_, i) => (i % 25 === 0 ? ms * 3 : ms));

/** Menjalankan pencarian di layar judul. `costMs` adalah lama satu frame di tiap tingkat. */
function search(costMs: Record<TierChoice['tier'], number>, from: TierChoice['tier']): TierChoice {
  let now = firstChoice(AUTO, from, null);
  for (let i = 0; i < 12 && !now.isSettled; i++) {
    const shown = Math.max(1000 / now.fps, costMs[now.tier]);
    now = judge(now, p90Of(frames(shown)), TITLE);
  }
  return now;
}

test('tingkat dan FPS dipilih dari contoh waktu frame', () => {
  const laptop = search({ low: 5, medium: 7, high: 11, ultra: 24 }, 'high');
  expect(laptop).toMatchObject({ tier: 'high', fps: 60, isSettled: true });
  const phone = search({ low: 15, medium: 24, high: 31, ultra: 52 }, 'medium');
  expect(phone).toMatchObject({ tier: 'high', fps: 30, isSettled: true });
  expect(search({ low: 4, medium: 5, high: 8, ultra: 14 }, 'medium')).toMatchObject({
    tier: 'ultra',
    fps: 60,
  });
  // Saat berkendara, frame ringan tidak menaikkan tingkat dan frame berat menurunkannya.
  expect(judge(laptop, 8, DRIVING)).toBe(laptop);
  expect(judge(laptop, 25, DRIVING)).toMatchObject({ tier: 'medium', fps: 60 });
  // Pilihan pemain tidak diganti, dan tingkat terendah masih bisa menurunkan rasio pikselnya.
  const fixed = firstChoice({ quality: 'ultra', fps: '60' }, 'low', null);
  expect(judge(fixed, 90, { quality: 'ultra', fps: '60', isTitle: false })).toBe(fixed);
  const lowest = firstChoice(AUTO, 'low', { tier: 'low', fps: 30 });
  expect(judge(lowest, 60, DRIVING).pixelRatio).toBe(0.875);
});
