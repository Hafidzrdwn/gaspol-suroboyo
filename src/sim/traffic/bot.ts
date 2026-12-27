import { type Arc, type Exit, laneLeft } from './arc';
import { type Spot, spotOn } from './axis';
import { BOT_KINDS, type BotKind, type BotTraits } from './botKinds';
import type { Curve } from './curves';
import { laneAfter } from './exits';
import { Track } from './track';

/** Apa pun yang menempati jalan, termasuk pemain. */
export interface Body extends Spot {
  yaw: number;
  speed: number;
  halfLengthM: number;
  halfWidthM: number;
}

/** Satu ruas rencana jalan beserta belokan di ujungnya. Jarak memakai `Bot.driven`. */
export interface Stage {
  arc: Arc;
  lane: number;
  /** Letak menyamping di ruas ini, meter ke kiri dari sumbunya. */
  left: number;
  exit: Exit | null;
  curve: Curve | null;
  begin: number;
  /** Garis henti, tempat belokannya mulai. */
  turnAt: number;
  end: number;
  /** Sudah mendapat giliran lewat di persimpangannya. */
  isCleared: boolean;
}

/** Sela ke tepi gang, dibanding lebarnya. Di gang 2 m tinggal sejengkal. */
const KERB_GAP = 0.05;
const LANE_GAP_M = 0.2;
const SWAY_M: Record<'nimble' | 'wide', number> = { nimble: 0.8, wide: 0.15 };

const smooth = (t: number) => t * t * (3 - 2 * t);

export class Bot implements Body {
  x = 0;
  y = 0;
  yaw = 0;
  speed = 0;
  accel = 0;
  /** Keadaan satu langkah sebelumnya, untuk dihaluskan saat digambar. */
  readonly before = { x: 0, y: 0, yaw: 0 };
  readonly kind: BotKind;
  readonly traits: BotTraits;
  readonly halfLengthM: number;
  readonly halfWidthM: number;
  /** Selera pribadi, 0 sampai 1: warna, kecepatan, dan letak di lajur. */
  readonly taste: number;
  /** Meter yang sudah ditempuh. */
  driven = 0;
  stages: Stage[] = [];
  /** Ruas yang baru ditinggal, selama ekornya masih di persimpangan. */
  tail: Stage | null = null;
  readonly track = new Track();
  /** Lama diam bukan karena lampu merah. */
  stuckS = 0;
  /** Sisa waktu sampai memikirkan lajur lagi. */
  thinkS: number;
  private readonly drift = { from: 0, at: 0, overM: 0 };

  constructor(kind: BotKind, taste: number) {
    this.kind = kind;
    this.traits = BOT_KINDS[kind];
    this.halfLengthM = this.traits.lengthM / 2;
    this.halfWidthM = this.traits.widthM / 2;
    this.taste = taste;
    this.thinkS = taste;
  }

  /** Motor dan becak boleh berada di mana saja di dalam lajur, dan menyelip di antaranya. */
  get isNimble(): boolean {
    return this.traits.size === 0;
  }

  get pace(): number {
    return this.traits.pace * (0.88 + 0.24 * this.taste);
  }

  get isDrifting(): boolean {
    return this.driven < this.drift.at + this.drift.overM;
  }

  /** Letak menyamping yang biasa dipakai di satu lajur. */
  restIn(arc: Arc, lane: number): number {
    if (arc.rival) return Math.max(0, arc.widthM * (0.5 - KERB_GAP) - this.halfWidthM);
    const spare = Math.max(0, arc.laneM / 2 - this.halfWidthM - LANE_GAP_M);
    const sway = Math.min(spare, SWAY_M[this.isNimble ? 'nimble' : 'wide']);
    return laneLeft(arc, lane) + sway * (2 * ((this.taste * 7) % 1) - 1);
  }

  /** Mulai bergeser ke `left`, selesai setelah `overM` meter. */
  driftTo(left: number, overM: number): void {
    const stage = this.stages[0]!;
    this.drift.from = this.leftAt(stage, this.driven);
    this.drift.at = this.driven;
    this.drift.overM = overM;
    stage.left = left;
  }

  leftAt(stage: Stage, driven: number): number {
    const { from, at, overM } = this.drift;
    if (stage !== this.stages[0] || overM === 0 || driven >= at + overM) return stage.left;
    return from + (stage.left - from) * smooth(Math.max(0, (driven - at) / overM));
  }

  /** Titik di jalur rencana setelah menempuh `driven` meter. */
  locate(driven: number, out: Spot): Spot {
    let n = 0;
    while (n < this.stages.length - 1 && driven >= this.stages[n]!.end) n++;
    const stage = this.stages[n]!;
    const { arc, exit, curve, begin, turnAt, end, lane } = stage;
    if (driven < turnAt || !curve || !exit)
      return spotOn(arc.axis, arc.start + driven - begin, this.leftAt(stage, driven), out);
    const next = this.stages[n + 1];
    const entered = Math.min(exit.last, Math.max(exit.first, lane));
    const offBefore = this.leftAt(stage, turnAt) - laneLeft(arc, entered);
    const offAfter = next ? next.left - laneLeft(next.arc, laneAfter(exit, lane)) : 0;
    const share = Math.min(1, (driven - turnAt) / (end - turnAt || 1));
    return spotOn(curve.axis, driven - turnAt, offBefore + (offAfter - offBefore) * smooth(share), out);
  }

  /** Memasang letak dan arah menurut `driven`. */
  place(): void {
    this.locate(this.driven, this);
    this.locate(this.driven - this.halfLengthM / 2, rear);
    this.locate(this.driven + this.halfLengthM / 2, nose);
    this.yaw = Math.atan2(nose.y - rear.y, nose.x - rear.x);
  }

  remember(): void {
    this.before.x = this.x;
    this.before.y = this.y;
    this.before.yaw = this.yaw;
  }

  /** Lepas dari dunia: giliran di persimpangan dikembalikan. */
  letGo(): void {
    for (const stage of [this.tail, ...this.stages]) if (stage) this.giveUp(stage);
  }

  giveUp(stage: Stage): void {
    if (!stage.isCleared) return;
    stage.isCleared = false;
    const { holders } = stage.arc.junction;
    holders.splice(holders.indexOf(this), 1);
  }
}

const rear: Spot = { x: 0, y: 0 };
const nose: Spot = { x: 0, y: 0 };
