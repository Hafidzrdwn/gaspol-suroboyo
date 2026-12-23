export interface LaunchOptions {
  debug: boolean;
  scene: 'lab' | null;
  /** Jam tetap 0 sampai 24, atau `null` untuk mengikuti jam WIB. */
  time: number | null;
}

function parseTime(text: string | null): number | null {
  const [, hour, minute] = /^(\d{1,2})[:.](\d{2})$/.exec(text ?? '') ?? [];
  if (!hour || !minute || Number(hour) > 23 || Number(minute) > 59) return null;
  return Number(hour) + Number(minute) / 60;
}

/** Mode pengembangan dari alamat, misalnya `?debug=1&scene=lab&time=17:15`. */
export function readLaunchOptions(search = location.search): LaunchOptions {
  const params = new URLSearchParams(search);
  const debug = params.get('debug') === '1';
  return {
    debug,
    scene: debug && params.get('scene') === 'lab' ? 'lab' : null,
    time: parseTime(params.get('time')),
  };
}
