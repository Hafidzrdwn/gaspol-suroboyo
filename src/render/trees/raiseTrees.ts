import type { Nursery } from './growTrees';

function growInWorker(): Promise<Nursery> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./treeWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<Nursery>) => {
      worker.terminate();
      resolve(data);
    };
    worker.onerror = reject;
  });
}

/** Membuat semua bentuk pohon di latar belakang, atau di utas utama kalau worker tidak bisa dipakai. */
export async function raiseTrees(): Promise<Nursery> {
  try {
    return await growInWorker();
  } catch {
    return (await import('./growTrees')).growTrees();
  }
}
