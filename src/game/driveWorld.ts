import type { Basin } from '../sim/basin';
import type { SegmentGrid } from '../sim/collide';
import type { RoughRoad } from '../sim/roughRoad';
import type { SolidGrid } from '../sim/solidProps';
import type { Surface } from '../sim/types';
import type { Pose } from '../world/roadPose';
import type { CityTraffic } from './cityTraffic';

/** Dunia tempat kendaraan pemain berjalan: kota, atau lab untuk mencoba kendaraan. */
export interface DriveWorld {
  grid: SegmentGrid;
  /** Pohon, tiang, dan benda jalan yang bisa ditabrak. */
  solids?: SolidGrid;
  /** Polisi tidur dan lubang di aspal. */
  rough?: RoughRoad;
  /** Kalimas. */
  river?: Basin;
  /** Kendaraan lain. */
  traffic?: CityTraffic;
  start: Pose;
  surfaceAt(x: number, y: number): Surface;
  /** Tinggi tanah untuk tampilan, misalnya trotoar. Tidak memengaruhi fisika. */
  heightAt?(x: number, y: number): number;
  /** Banyaknya debu di permukaan jalan, 0 sampai 1. */
  dustAt?(x: number, y: number): number;
  /** Tempat aman terdekat saat pemain menekan pulihkan. */
  recover(from: Pose): Pose;
  /** Tepi jalan di darat, tempat kendaraan yang tercebur diangkat. */
  rescue?(from: Pose): Pose;
  /** Dipanggil tiap frame dengan posisi pemain dan jam sim, untuk memperbarui dunia di sekitarnya. */
  visit?(x: number, y: number, seconds: number): void;
  /** Mengatur seberapa jauh dunia dimuat. */
  setReach?(chunkRadius: number): void;
  /** Benar selama bagian dunia di sekitar pemain masih diunduh atau disiapkan. */
  isLoading?(): boolean;
}
