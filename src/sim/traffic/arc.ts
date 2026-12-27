import type { Axis } from './axis';
import type { Bot } from './bot';
import type { TrafficRoad } from './clusters';
import type { Curve } from './curves';
import type { Side } from './laneRules';

/** 0 motor dan becak, 1 mobil, 2 bus. */
export type Size = 0 | 1 | 2;

/** Satu jalan untuk satu arah laju. Jarak diukur di sumbunya, searah laju. */
export interface Arc {
  id: number;
  road: TrafficRoad;
  /** Benar kalau melaju dari titik terakhir jalan ke titik pertamanya. */
  isBack: boolean;
  /** Simpul asal dan tujuan. */
  from: number;
  to: number;
  axis: Axis;
  /** Bagian di luar persimpangan. `end` adalah garis henti. */
  start: number;
  end: number;
  /** Arah laju di `start` dan `end`. */
  startYaw: number;
  endYaw: number;
  /** Lajur untuk arah ini, dihitung dari tepi kiri. */
  lanes: number;
  laneM: number;
  widthM: number;
  /** Arah sebaliknya di jalan satu lajur yang dipakai berdua. */
  rival: Arc | null;
  junction: Junction;
  exits: Exit[];
  signal: { phase: number; phases: number } | null;
  /** Ukuran kendaraan yang boleh masuk dan tidak akan terjebak di ujung buntu. */
  takes: Record<Size, boolean>;
}

/** Jalan keluar dari ujung sebuah `Arc`. */
export interface Exit {
  to: Arc;
  side: Side;
  /** Lajur yang boleh dipakai, dan lajur tujuannya. */
  first: number;
  last: number;
  shift: number;
  /** Ruas di dalam persimpangan yang dilewati. */
  via: ReadonlyArray<ArrayLike<number>>;
  curves: Curve[];
}

export interface Junction {
  /** Benar kalau ada lebih dari satu jalan yang masuk. */
  isShared: boolean;
  /** Bot yang sudah mendapat giliran lewat. */
  holders: Bot[];
}

/** Tengah lajur, dalam meter ke kiri dari sumbu jalan. */
export const laneLeft = ({ widthM, laneM }: Arc, lane: number) => widthM / 2 - (lane + 0.5) * laneM;
