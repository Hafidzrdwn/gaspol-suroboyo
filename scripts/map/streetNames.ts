import { artOf, MAX_STREETS } from '../../src/world/signArt';

/** Nama jalan yang muncul di papan penunjuk. Satu daftar untuk semua petak, urut pertama kali dipakai. */
export class StreetNames {
  readonly list: string[] = [];

  /** `undefined` kalau lembar gambarnya sudah penuh. */
  artFor(name: string): number | undefined {
    const found = this.list.indexOf(name);
    if (found >= 0) return artOf('street', found);
    if (this.list.length >= MAX_STREETS) return undefined;
    return artOf('street', this.list.push(name) - 1);
  }
}
