import type { Site } from '../../world/placeSites';
import type { ReadyChunk } from './readyChunk';

export interface ChunkRequest {
  id: number;
  bytes: ArrayBuffer;
  sites: readonly Site[];
}
export type ChunkAnswer = { id: number; chunk: ReadyChunk } | { id: number; error: string };

interface Waiting {
  request: ChunkRequest;
  resolve(chunk: ReadyChunk): void;
  reject(reason: unknown): void;
}

/**
 * Membuka chunk di latar belakang, supaya kota yang baru masuk tidak menahan gambar.
 * Kalau worker tidak bisa dipakai, pekerjaannya pindah ke utas utama.
 */
export class ChunkReader {
  private readonly sites: readonly Site[];
  private readonly waiting = new Map<number, Waiting>();
  private worker: Worker | null = null;
  private lastId = 0;

  constructor(sites: readonly Site[]) {
    this.sites = sites;
    try {
      this.worker = new Worker(new URL('./chunkWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }: MessageEvent<ChunkAnswer>) => this.receive(data);
      this.worker.onerror = () => this.abandonWorker();
    } catch {
      this.worker = null;
    }
  }

  read(bytes: ArrayBuffer): Promise<ReadyChunk> {
    return new Promise((resolve, reject) => {
      const request = { id: ++this.lastId, bytes, sites: this.sites };
      const waiting = { request, resolve, reject };
      if (!this.worker) {
        this.readHere(waiting);
        return;
      }
      this.waiting.set(request.id, waiting);
      this.worker.postMessage(request);
    });
  }

  close(): void {
    this.worker?.terminate();
    this.worker = null;
    this.waiting.clear();
  }

  private receive(answer: ChunkAnswer): void {
    const waiting = this.waiting.get(answer.id);
    this.waiting.delete(answer.id);
    if ('chunk' in answer) waiting?.resolve(answer.chunk);
    else waiting?.reject(new Error(answer.error));
  }

  private abandonWorker(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const waiting of this.waiting.values()) this.readHere(waiting);
    this.waiting.clear();
  }

  private readHere({ request, resolve, reject }: Waiting): void {
    import('./readyChunk')
      .then(({ readyChunk }) => readyChunk(request.bytes, request.sites))
      .then(resolve, reject);
  }
}
