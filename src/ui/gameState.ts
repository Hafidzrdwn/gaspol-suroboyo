import { signal } from '@preact/signals';

export type Panel = 'menu' | 'map' | 'settings' | 'about';

/** Pemain sudah menekan tombol jalan, walau kotanya mungkin masih dimuat. */
export const playing = signal(false);
export const panel = signal<Panel | null>(null);

export interface CityStatus {
  progress: number;
  state: 'loading' | 'ready' | 'failed';
  /** Nama jalan tempat pemain akan mulai. */
  roadName: string;
}
export const cityStatus = signal<CityStatus>({ progress: 0, state: 'loading', roadName: '' });

/** Menutup panel. Dari pengaturan saat berkendara, kembali ke menu jeda dulu. */
export function closePanel(): void {
  const cameFromMenu = playing.value && (panel.value === 'settings' || panel.value === 'about');
  panel.value = cameFromMenu ? 'menu' : null;
}

export function togglePanel(wanted: 'menu' | 'map'): void {
  panel.value = panel.value === null ? wanted : null;
}
