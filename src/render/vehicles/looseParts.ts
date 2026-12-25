import type { Bone } from 'three';
import type { Vec3 } from './shapes';

/** Bagian yang miring, lalu lepas, saat bodi makin rusak. */
export interface Loose {
  /** Kemiringan dalam radian terhadap titik pasangnya. */
  sag: Vec3;
  sagsBelow: number;
  fallsBelow: number;
  /** Kepingan yang terlempar saat lepas. Tanpa warna berarti sewarna cat. */
  piece: { size: Vec3; color?: string };
}

export interface FallenPart {
  /** Titik pasangnya di badan kendaraan. */
  at: Vec3;
  size: Vec3;
  color: string | undefined;
}

type Hold = 'firm' | 'sagging' | 'gone';
const WEAKER: Record<Hold, number> = { firm: 0, sagging: 1, gone: 2 };
/** Bukan nol, supaya arah cahayanya tetap terhitung. */
const GONE_SCALE = 1e-4;
/** Bagian sejauh ini dari titik kena ikut lepas. */
const REACH_M = 1.4;

interface Part {
  bone: Bone;
  at: Vec3;
  loose: Loose;
  /** Akibat benturan, berlaku sampai diperbaiki walau kondisi bodinya masih bagus. */
  struck: Hold;
  shown: Hold;
}

export class LooseParts {
  private readonly parts: Part[] = [];
  private condition = 1;
  private fallen: FallenPart[] = [];

  add(bone: Bone, at: Vec3, loose: Loose): void {
    this.parts.push({ bone, at, loose, struck: 'firm', shown: 'firm' });
  }

  setCondition(condition: number): void {
    this.condition = condition;
    if (condition === 1) for (const part of this.parts) part.struck = 'firm';
    this.show();
  }

  /** Bagian terdekat dari titik kena menjadi miring, atau langsung lepas. */
  strike(aheadM: number, leftM: number, isSevere: boolean): void {
    const hold: Hold = isSevere ? 'gone' : 'sagging';
    let nearest: Part | null = null;
    let nearestM = REACH_M;
    for (const part of this.parts) {
      const distance = Math.hypot(part.at[0] - aheadM, part.at[2] + leftM);
      if (WEAKER[part.shown] >= WEAKER[hold] || distance > nearestM) continue;
      nearest = part;
      nearestM = distance;
    }
    if (nearest) nearest.struck = hold;
    this.show();
  }

  /** Bagian yang lepas sejak dipanggil terakhir. */
  takeFallen(): readonly FallenPart[] {
    const { fallen } = this;
    if (fallen.length > 0) this.fallen = [];
    return fallen;
  }

  private show(): void {
    for (const part of this.parts) {
      const { bone, at, loose, struck } = part;
      const worn: Hold =
        this.condition < loose.fallsBelow ? 'gone' : this.condition < loose.sagsBelow ? 'sagging' : 'firm';
      const hold = WEAKER[struck] > WEAKER[worn] ? struck : worn;
      if (hold === part.shown) continue;
      if (hold === 'gone') this.fallen.push({ at, size: loose.piece.size, color: loose.piece.color });
      part.shown = hold;
      if (hold === 'firm') bone.rotation.set(0, 0, 0);
      else bone.rotation.set(...loose.sag);
      bone.scale.setScalar(hold === 'gone' ? GONE_SCALE : 1);
    }
  }
}
