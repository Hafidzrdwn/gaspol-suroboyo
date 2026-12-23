export interface LaunchOptions {
  debug: boolean;
  scene: 'lab' | null;
}

/** Mode pengembangan dari alamat, misalnya `?debug=1&scene=lab`. */
export function readLaunchOptions(search = location.search): LaunchOptions {
  const params = new URLSearchParams(search);
  const debug = params.get('debug') === '1';
  return { debug, scene: debug && params.get('scene') === 'lab' ? 'lab' : null };
}
