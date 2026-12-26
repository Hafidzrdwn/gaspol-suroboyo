import { chunkCoord } from './mapFormat';
import { type ChunkRef, fetchBytes } from './mapLoader';

const MAX_DOWNLOADS = 4;
/** Mengirim chunk ke GPU menahan utas utama, jadi satu saja tiap frame. */
const MAX_ADDED_PER_FRAME = 1;
const RETRY_AFTER_MS = 4000;

/** Membuka berkas chunk menjadi bentuk yang siap ditampilkan. */
export interface ChunkSource<Chunk> {
  read(bytes: ArrayBuffer, key: string): Promise<Chunk>;
  close(): void;
}

export interface ChunkSink<Chunk> {
  add(key: string, chunk: Chunk): void;
  remove(key: string): void;
}

const ringOf = ({ cx, cy }: ChunkRef, px: number, py: number) =>
  Math.max(Math.abs(cx - px), Math.abs(cy - py));

/** Memuat chunk di sekitar pemain dan melepas yang sudah jauh. */
export class ChunkStreamer<Chunk> {
  radius: number;
  private readonly chunks: readonly ChunkRef[];
  private readonly sink: ChunkSink<Chunk>;
  private readonly source: ChunkSource<Chunk>;
  private readonly shown = new Set<string>();
  private readonly loading = new Set<string>();
  private readonly ready = new Map<string, Chunk>();
  private readonly retryAt = new Map<string, number>();
  private closed = false;
  /** Selama tempat baru disiapkan, posisi lama tidak boleh melepasnya lagi. */
  private filling = false;

  constructor(
    chunks: readonly ChunkRef[],
    sink: ChunkSink<Chunk>,
    source: ChunkSource<Chunk>,
    radius: number,
  ) {
    this.chunks = chunks;
    this.sink = sink;
    this.source = source;
    this.radius = radius;
  }

  get shownCount(): number {
    return this.shown.size;
  }

  get isBusy(): boolean {
    return this.filling || this.loading.size + this.ready.size > 0;
  }

  /** Dipanggil tiap frame dengan posisi pemain. */
  update(x: number, y: number): void {
    if (this.filling) return;
    const [px, py] = [chunkCoord(x), chunkCoord(y)];
    let added = 0;
    let next: ChunkRef | null = null;
    for (const chunk of this.chunks) {
      const ring = ringOf(chunk, px, py);
      if (ring > this.radius + 1) this.drop(chunk.key);
      if (ring > this.radius || this.shown.has(chunk.key)) continue;
      const data = this.ready.get(chunk.key);
      if (data && added < MAX_ADDED_PER_FRAME) {
        this.show(chunk.key, data);
        added++;
      }
      if (!data && this.canLoad(chunk.key) && (!next || ring < ringOf(next, px, py))) next = chunk;
    }
    if (next && this.loading.size < MAX_DOWNLOADS) void this.load(next);
  }

  /** Memuat dan menampilkan sekitar satu titik sebelum pemain ditaruh di sana. */
  async fill(x: number, y: number, radius: number): Promise<void> {
    const [px, py] = [chunkCoord(x), chunkCoord(y)];
    const near = this.chunks.filter((chunk) => ringOf(chunk, px, py) <= radius && !this.shown.has(chunk.key));
    this.filling = true;
    try {
      await Promise.all(
        near.map(async ({ key, url }) => {
          const data = this.ready.get(key) ?? (await this.source.read(await fetchBytes(url), key));
          if (!this.closed) this.show(key, data);
        }),
      );
    } finally {
      this.filling = false;
    }
  }

  close(): void {
    this.closed = true;
    this.source.close();
    this.ready.clear();
  }

  private canLoad(key: string): boolean {
    return !this.loading.has(key) && performance.now() >= (this.retryAt.get(key) ?? 0);
  }

  private async load({ key, url }: ChunkRef): Promise<void> {
    this.loading.add(key);
    try {
      const data = await this.source.read(await fetchBytes(url), key);
      if (!this.closed) this.ready.set(key, data);
      this.retryAt.delete(key);
    } catch {
      // Koneksi putus sebentar tidak boleh menghentikan permainan.
      this.retryAt.set(key, performance.now() + RETRY_AFTER_MS);
    }
    this.loading.delete(key);
  }

  private show(key: string, data: Chunk): void {
    this.ready.delete(key);
    this.shown.add(key);
    this.sink.add(key, data);
  }

  private drop(key: string): void {
    this.ready.delete(key);
    if (this.shown.delete(key)) this.sink.remove(key);
  }
}
