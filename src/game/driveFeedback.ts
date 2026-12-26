import { type Material, playImpact, playSmash, playThump } from '../audio/crashSounds';
import { Horn } from '../audio/horn';
import { playBubbles, playSplash } from '../audio/waterSounds';
import type { DriverInput } from '../input/driverInput';
import { Haptics, type Rumble } from '../input/haptics';
import { prefersStillness } from '../platform/stillness';
import type { StageFrame } from '../render/stageFrame';
import { WATER_LEVEL_M } from '../sim/basin';
import { type ImpactTier, tierOf } from '../sim/damage';
import { clamp } from '../sim/math';
import { BUMP_RULES } from '../sim/roughRoad';
import type { Solid } from '../sim/solidProps';
import type { SolidKind } from '../sim/solidRules';
import type { DriveSession } from './driveSession';

const SLOW = { holdS: 0.6, releaseS: 0.2, rate: 0.25, rearmS: 3 } as const;
const IMPACT_GAP_S = 0.15;
/** Menerobos deretan pot cukup terdengar beberapa kali, bukan semuanya sekaligus. */
const MOST_SMASHES = 3;
const FULL_JOLT_EXCESS_MS = 9;
const KERB_STEP_M = 0.06;
const KERB_FROM_MS = 1.5;
const SKID = { slipMs: 1.6, handbrakeMs: 3, everyS: 0.12 } as const;

const IMPACT_RUMBLE: Record<Exclude<ImpactTier, 'none'>, Rumble> = {
  light: { strong: 0.25, weak: 0.5, ms: 60 },
  hard: { strong: 0.75, weak: 0.7, ms: 170 },
  severe: { strong: 1, weak: 1, ms: 420 },
};
const SMASH_RUMBLE: Rumble = { strong: 0.35, weak: 0.4, ms: 70 };
const SKID_RUMBLE: Rumble = { strong: 0.08, weak: 0.3, ms: 45 };
const SPLASH_RUMBLE: Rumble = { strong: 0.8, weak: 0.6, ms: 320 };
const BUBBLES_EVERY_S = 0.34;
const GEAR_RUMBLE: Rumble = { strong: 0, weak: 0.35, ms: 25 };

const MADE_OF: Partial<Record<SolidKind, Material>> = {
  planter: 'pottery',
  bin: 'plastic',
  cone: 'plastic',
  waterBarrier: 'plastic',
  cart: 'wood',
  tent: 'wood',
  bench: 'wood',
  flowerStall: 'plastic',
  flowerBoard: 'wood',
  barrier: 'concrete',
  bollard: 'concrete',
  parapet: 'concrete',
};

type Hits = Pick<StageFrame, 'hit' | 'hitSide' | 'hitTier' | 'hitAheadM' | 'hitLeftM' | 'splash'> & {
  broken: Solid[];
};

/** Mengubah kejadian di sim menjadi gerak lambat, getaran, dan suara. */
export class DriveFeedback {
  readonly haptics = new Haptics();
  /** Dibaca langsung oleh gambar lewat `StageFrame`. */
  readonly hits: Hits = {
    hit: 0,
    hitSide: 'front',
    hitTier: 'none',
    hitAheadM: 0,
    hitLeftM: 0,
    broken: [],
    splash: { x: 0, y: 0, speed: 0 },
  };
  private readonly horn = new Horn();
  private slowS = 0;
  private sinceSlowS: number = SLOW.rearmS;
  private sinceImpactS: number = IMPACT_GAP_S;
  private sinceSkidS = 0;
  private sinceBubblesS = 0;
  private jolt = 0;
  private gear = 1;
  private ground = 0;

  /** Mengembalikan lamanya sim berjalan di frame ini. Langkahnya tetap, hanya jumlahnya yang berkurang. */
  begin(frameSeconds: number): number {
    this.hits.hit = 0;
    this.hits.hitTier = 'none';
    this.hits.broken.length = 0;
    this.hits.splash.speed = 0;
    this.jolt = 0;
    this.sinceSlowS += frameSeconds;
    this.sinceImpactS += frameSeconds;
    this.sinceSkidS += frameSeconds;
    this.sinceBubblesS += frameSeconds;
    if (this.slowS <= 0) return frameSeconds;
    this.slowS -= frameSeconds;
    const release = 1 - clamp(this.slowS / SLOW.releaseS, 0, 1);
    return frameSeconds * (SLOW.rate + (1 - SLOW.rate) * release);
  }

  /** Dipanggil setelah tiap langkah sim. */
  feel({ impact, bump, state, world, river }: DriveSession): void {
    const { hits } = this;
    if (impact.speed > hits.hit) {
      Object.assign(hits, {
        hit: impact.speed,
        hitSide: impact.side,
        hitTier: tierOf(impact.speed),
        hitAheadM: impact.aheadM,
        hitLeftM: impact.leftM,
      });
    }
    if (river.splash.speed > hits.splash.speed) Object.assign(hits.splash, river.splash);
    world.solids?.forEachFresh(this.collect);
    if (!bump) return;
    const excess = Math.abs(state.speed) - BUMP_RULES[bump.kind].safeMs * 0.5;
    this.jolt = Math.max(this.jolt, clamp(excess / FULL_JOLT_EXCESS_MS, 0.12, 1));
  }

  /** Sekali per frame selama berkendara, setelah semua langkah sim. */
  play(session: DriveSession, input: DriverInput, ground: number): void {
    this.horn.hold(input.isHonking, session.spec.cls);
    this.playImpact();
    this.playSmashes();
    this.feelRiver(session);
    this.feelRoad(session, input, ground);
  }

  quiet(): void {
    this.horn.hold(false, 'car');
    this.slowS = 0;
  }

  private readonly collect = (solid: Solid): void => {
    this.hits.broken.push(solid);
  };

  private playImpact(): void {
    const { hit, hitTier } = this.hits;
    if (hitTier === 'none' || this.sinceImpactS < IMPACT_GAP_S) return;
    this.sinceImpactS = 0;
    playImpact(hitTier, hit);
    this.haptics.play(IMPACT_RUMBLE[hitTier]);
    if (hitTier !== 'severe' || this.sinceSlowS < SLOW.rearmS || prefersStillness()) return;
    this.slowS = SLOW.holdS;
    this.sinceSlowS = 0;
  }

  private playSmashes(): void {
    const { broken } = this.hits;
    for (let i = 0; i < Math.min(MOST_SMASHES, broken.length); i++) {
      const { kind, knock } = broken[i]!;
      playSmash(MADE_OF[kind] ?? 'metal', knock?.speed ?? 0);
    }
    if (broken.length > 0) this.haptics.play(SMASH_RUMBLE);
  }

  private feelRiver({ river, visual }: DriveSession): void {
    const { speed } = this.hits.splash;
    if (speed > 0) {
      playSplash(speed);
      this.haptics.play(SPLASH_RUMBLE);
    }
    const isSinking = river.isFalling && visual.drop < WATER_LEVEL_M;
    if (!isSinking || this.sinceBubblesS < BUBBLES_EVERY_S) return;
    this.sinceBubblesS = 0;
    playBubbles();
  }

  private feelRoad({ state }: DriveSession, { control }: DriverInput, ground: number): void {
    const speed = Math.abs(state.speed);
    const hasClimbed = Math.abs(ground - this.ground) > KERB_STEP_M && speed > KERB_FROM_MS;
    const jolt = Math.max(this.jolt, hasClimbed ? clamp(speed / 12, 0.2, 0.7) : 0);
    this.ground = ground;
    if (jolt > 0) {
      playThump(jolt);
      this.haptics.play({ strong: jolt * 0.7, weak: jolt * 0.5, ms: 35 + 70 * jolt });
    }
    if (state.gear !== this.gear) this.haptics.play(GEAR_RUMBLE);
    this.gear = state.gear;
    const isSkidding = Math.abs(state.slip) > SKID.slipMs || (control.handbrake && speed > SKID.handbrakeMs);
    if (!isSkidding || this.sinceSkidS < SKID.everyS) return;
    this.sinceSkidS = 0;
    this.haptics.play(SKID_RUMBLE);
  }
}
