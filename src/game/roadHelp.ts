import { signal } from '@preact/signals';
import { repair } from '../sim/damage';
import { addRoadsideFuel, fillAtPump, isEnergyLow } from '../sim/energy';
import { type PlaceKind, ROADSIDE_WAIT_S, type Service, serviceFor } from '../sim/services';
import { isInSite, type Site } from '../world/placeSites';
import type { DriveSession } from './driveSession';
import { notice } from './guide';

const STOPPED_MS = 0.5;
/** Bensin eceran diantar ke tempat ia dipanggil. */
const WAIT_REACH_M = 3;

/** Layanan yang bisa dipakai sekarang, atau yang sedang berjalan. */
export const offer = signal<Service | null>(null);
/** 0 sampai 1 selama layanan berjalan, `null` kalau belum dimulai. */
export const serviceProgress = signal<number | null>(null);

const DONE: Record<Service, string> = {
  pump: 'Tangki penuh',
  repair: 'Kendaraan sudah diperbaiki',
  roadside: 'Bensin eceran sudah diisi, cukup untuk ke SPBU',
  tow: 'Kendaraan sampai di bengkel',
};
const LEFT: Record<Service, string> = {
  pump: '',
  repair: 'Perbaikan berhenti karena kendaraan pergi',
  roadside: 'Bensin eceran batal karena kendaraan pergi',
  tow: '',
};

interface Now {
  place: PlaceKind | null;
  hasStopped: boolean;
  isActing: boolean;
}

type Trouble = 'stalled' | 'empty' | 'soaked' | 'low' | null;

function troubleOf({ state }: DriveSession): Trouble {
  if (state.condition.engine === 0) return 'stalled';
  if (state.energy === 0) return 'empty';
  if (state.wetS > 0) return 'soaked';
  return isEnergyLow(state) ? 'low' : null;
}

/** SPBU, bengkel, derek, dan bensin eceran. Semuanya gratis. */
export class RoadHelp {
  private readonly sites: readonly Site[];
  private readonly tow: (workshop: Site) => Promise<void>;
  private running: Service | null = null;
  private elapsed = 0;
  private calledAt = { x: 0, y: 0 };
  private wasActing = false;
  private trouble: Trouble = null;

  constructor(sites: readonly Site[], tow: (workshop: Site) => Promise<void>) {
    this.sites = sites;
    this.tow = tow;
  }

  nearest(kind: PlaceKind, { x, y }: { x: number; y: number }): Site | null {
    let best: Site | null = null;
    let bestM = Number.POSITIVE_INFINITY;
    for (const site of this.sites) {
      const distance = Math.hypot(site.x - x, site.y - y);
      if (site.kind === kind && distance < bestM) [best, bestM] = [site, distance];
    }
    return best;
  }

  /** `isActing` benar selama tombol layanan ditahan. */
  update(session: DriveSession, isActing: boolean, dt: number): void {
    const isPressed = isActing && !this.wasActing;
    this.wasActing = isActing;
    this.warn(session);
    const { state } = session;
    const hasStopped = Math.abs(state.speed) < STOPPED_MS && !session.isHelpless;
    const place = hasStopped ? this.placeAt(state.x, state.y) : null;
    const ending = this.running && this.advance(this.running, session, { place, hasStopped, isActing }, dt);
    if (ending !== null) this.finish(ending);
    const available = hasStopped ? serviceFor(state, place) : null;
    if (!this.running && isPressed && available) this.start(available, session);
    offer.value = this.running ?? available;
  }

  /** Menghapus tawaran dari HUD saat permainan ditutup. */
  clear(): void {
    this.running = null;
    offer.value = null;
    serviceProgress.value = null;
  }

  private placeAt(x: number, y: number): PlaceKind | null {
    return this.sites.find((site) => isInSite(site, x, y))?.kind ?? null;
  }

  private start(service: Service, { state }: DriveSession): void {
    this.running = service;
    this.elapsed = 0;
    this.calledAt = { x: state.x, y: state.y };
    serviceProgress.value = 0;
    if (service !== 'tow') return;
    const workshop = this.nearest('repair', state);
    if (workshop) void this.tow(workshop).then(() => this.finish(DONE.tow));
    else this.finish('Tidak ada bengkel di sekitar sini');
  }

  /** Pesan penutup kalau layanannya berakhir di langkah ini, atau `null` kalau masih berjalan. */
  private advance(service: Service, { state }: DriveSession, now: Now, dt: number): string | null {
    this.elapsed += dt;
    if (service === 'pump') {
      if (now.place !== 'fuel' || !now.isActing) return LEFT.pump;
      fillAtPump(state, dt);
      return this.report(state.energy, service);
    }
    if (service === 'repair') {
      if (now.place !== 'repair') return LEFT.repair;
      repair(state.condition, dt);
      return this.report(Math.min(...Object.values(state.condition)), service);
    }
    // Derek berakhir sendiri setelah kendaraan dipindah.
    if (service === 'tow') return null;
    const strayed = Math.hypot(state.x - this.calledAt.x, state.y - this.calledAt.y);
    if (!now.hasStopped || strayed > WAIT_REACH_M) return LEFT.roadside;
    if (this.elapsed >= ROADSIDE_WAIT_S) addRoadsideFuel(state);
    return this.report(this.elapsed / ROADSIDE_WAIT_S, service);
  }

  private report(share: number, service: Service): string | null {
    serviceProgress.value = Math.round(Math.min(1, share) * 100) / 100;
    return share >= 1 ? DONE[service] : null;
  }

  private finish(message: string): void {
    this.running = null;
    serviceProgress.value = null;
    if (message) notice.value = message;
  }

  private soakedAdvice({ state }: DriveSession): string {
    const workshop = this.nearest('repair', state);
    const where = workshop ? `. Terdekat: ${workshop.name}, tanda B di peta kecil` : '';
    return `Mesin kemasukan air dan tersendat. Bawa ke bengkel${where}`;
  }

  /** Satu pesan tiap kali keadaannya berubah. */
  private warn(session: DriveSession): void {
    const trouble = troubleOf(session);
    if (trouble === this.trouble) return;
    this.trouble = trouble;
    if (trouble === 'stalled') notice.value = 'Mesin mogok. Berhenti untuk memanggil derek';
    if (trouble === 'empty') notice.value = 'Bensin habis. Berhenti untuk memanggil bensin eceran';
    if (trouble === 'soaked') notice.value = this.soakedAdvice(session);
    if (trouble !== 'low') return;
    const station = this.nearest('fuel', session.state);
    notice.value = station
      ? `Bensin tinggal sedikit. Terdekat: ${station.name}, tanda S di peta kecil`
      : 'Bensin tinggal sedikit';
  }
}
