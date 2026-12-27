import { type ChunkCover, COVER_SPLIT, WALL_FIELDS } from './chunkCover';

/** Celah terkecil yang masih terhitung sekitar dua piksel di layar 1080p. */
const RAYS = 4096;
const QUARTER = RAYS / 4;
/** Garis berdampingan diringkas ke yang paling rendah, supaya pengujian benda lebar tetap cepat. */
const BLOCK = 8;
const BLOCKS = RAYS / BLOCK;
/** Dinding dikelompokkan menurut jaraknya. Benda hanya diuji dengan dinding yang pasti di depannya. */
const RINGS_M = [30, 60, 120, 240, 480] as const;
const NOTHING = -1e9;

/** Nomor garis ke arah (x, y): timur 0, lalu berlawanan jarum jam. Urut seperti sudut, tapi tanpa atan2. */
function rayTo(x: number, y: number): number {
  const share = y / (Math.abs(x) + Math.abs(y));
  return QUARTER * (x < 0 ? 2 - share : y < 0 ? 4 + share : share);
}

const RAY_X = new Float32Array(RAYS);
const RAY_Y = new Float32Array(RAYS);
for (let ray = 0; ray < RAYS; ray++) {
  const turn = ray / QUARTER;
  const x = Math.abs(turn - 2) - 1;
  const y = turn < 1 ? turn : turn < 3 ? 2 - turn : turn - 4;
  RAY_X[ray] = x / Math.hypot(x, y);
  RAY_Y[ray] = y / Math.hypot(x, y);
}

/**
 * Garis atap gedung di sekeliling mata, ke segala arah. Karena tidak bergantung pada arah kamera,
 * memutar kamera secepat apa pun tidak membuat apa pun hilang.
 */
export class Horizon {
  private readonly slopes = RINGS_M.map(() => new Float32Array(RAYS));
  private readonly lowest = RINGS_M.map(() => new Float32Array(BLOCKS));
  private x = 0;
  private y = 0;
  private height = 0;

  /** `covers` cukup chunk yang dekat, karena gedung yang jauh hanya menutupi sedikit. */
  trace(x: number, y: number, height: number, covers: Iterable<ChunkCover>): void {
    this.x = x;
    this.y = y;
    this.height = height;
    for (const ring of this.slopes) ring.fill(NOTHING);
    for (const { walls } of covers)
      for (let i = 0; i < walls.length; i += WALL_FIELDS)
        this.raise(walls[i]! - x, walls[i + 1]! - y, walls[i + 2]! - x, walls[i + 3]! - y, walls[i + 4]!);
    this.settle();
  }

  /** Benar kalau kotak setinggi `top` ini seluruhnya di balik gedung. */
  hides(left: number, low: number, right: number, high: number, top: number): boolean {
    const [l, b, r, t] = [left - this.x, low - this.y, right - this.x, high - this.y];
    const [dx, dy] = [Math.max(l, 0, -r), Math.max(b, 0, -t)];
    const near = Math.sqrt(dx * dx + dy * dy);
    let ring = RINGS_M.length - 1;
    while (ring >= 0 && RINGS_M[ring]! > near) ring--;
    const lowest = this.lowest[ring];
    if (!lowest) return false;
    const rise = top - this.height;
    // Yang lebih rendah dari mata paling mudah terlihat di ujung jauhnya.
    const [farX, farY] = [Math.max(-l, r), Math.max(-b, t)];
    const slope = rise / (rise > 0 ? near : Math.sqrt(farX * farX + farY * farY));
    // Dua sudut kotak yang menjadi tepinya dilihat dari mata.
    const isBeside = b <= 0 && t >= 0;
    const isAhead = l <= 0 && r >= 0;
    const from = rayTo(b > 0 || (isBeside && r < 0) ? r : l, l > 0 || (isAhead && b > 0) ? b : t);
    let to = rayTo(b > 0 || (isBeside && l > 0) ? l : r, r < 0 || (isAhead && b > 0) ? b : t);
    if (to < from) to += RAYS;
    const last = Math.floor((to + 1) / BLOCK);
    for (let block = Math.floor(from / BLOCK); block <= last; block++)
      if (lowest[block % BLOCKS]! < slope) return false;
    return true;
  }

  /** Benar kalau garis atap ke arah (x, y) lebih tinggi dari `slope`, misalnya saat matahari tertutup. */
  covers(x: number, y: number, slope: number): boolean {
    return this.slopes.at(-1)![Math.round(rayTo(x, y)) % RAYS]! > slope;
  }

  /** Benar kalau semua kotak di dalam chunk tertutup. */
  hidesChunk({ box: [left, low, right, high], tops }: ChunkCover): boolean {
    const [wide, deep] = [(right - left) / COVER_SPLIT, (high - low) / COVER_SPLIT];
    for (let i = 0; i < tops.length; i++) {
      const cellX = left + (i % COVER_SPLIT) * wide;
      const cellY = low + Math.floor(i / COVER_SPLIT) * deep;
      if (!this.hides(cellX, cellY, cellX + wide, cellY + deep, tops[i]!)) return false;
    }
    return true;
  }

  /** Satu dinding menaikkan garis atap di semua arah yang dilewatinya. Letaknya relatif terhadap mata. */
  private raise(ax: number, ay: number, bx: number, by: number, top: number): void {
    const cross = ax * by - ay * bx;
    const rise = top - this.height;
    // Dinding yang membelakangi mata tidak digambar, jadi tidak boleh menutupi.
    if (cross >= 0 || rise <= 0) return;
    const from = Math.ceil(rayTo(bx, by));
    let to = rayTo(ax, ay);
    if (to < from - 1) to += RAYS;
    const [ex, ey] = [bx - ax, by - ay];
    for (let ray = from; ray <= to; ray++) {
      const at = ray % RAYS;
      const away = cross / (RAY_X[at]! * ey - RAY_Y[at]! * ex);
      let ring = 0;
      while (ring < RINGS_M.length && away > RINGS_M[ring]!) ring++;
      const slopes = this.slopes[ring];
      if (slopes && rise > slopes[at]! * away) slopes[at] = rise / away;
    }
  }

  /** Gedung dekat ikut menutupi yang jauh, lalu tiap kelompok arah diringkas. */
  private settle(): void {
    for (let ring = 0; ring < RINGS_M.length; ring++) {
      const slopes = this.slopes[ring]!;
      const nearer = this.slopes[ring - 1];
      const lowest = this.lowest[ring]!;
      for (let block = 0; block < BLOCKS; block++) {
        let least = Number.POSITIVE_INFINITY;
        for (let i = block * BLOCK; i < (block + 1) * BLOCK; i++) {
          if (nearer && nearer[i]! > slopes[i]!) slopes[i] = nearer[i]!;
          if (slopes[i]! < least) least = slopes[i]!;
        }
        lowest[block] = least;
      }
    }
  }
}
