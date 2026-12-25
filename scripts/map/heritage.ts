const HERITAGE_STREETS: ReadonlySet<string> = new Set(['Jalan Tunjungan']);
export const isHeritageStreet = (name: string) => HERITAGE_STREETS.has(name);

/** Putih dan krem, seperti hampir semua gedung lama di Tunjungan. */
export const HERITAGE_TINTS = [29, 5, 11] as const;
/** Huruf timbul, neon, dan plat. Spanduk vinil tidak terlihat di gedung cagar budaya. */
export const HERITAGE_LOOKS: ReadonlySet<string> = new Set(['neon', 'timbul', 'plat', 'lama']);
/** Usaha yang tidak ada di pertokoan cagar budaya. */
export const OFF_STREET: ReadonlySet<string> = new Set(['home', 'motor', 'build', 'school', 'store']);
