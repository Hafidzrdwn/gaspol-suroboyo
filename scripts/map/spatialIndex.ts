import type { Rect } from './project';

const CELL_M = 32;

export class SpatialIndex<Item> {
  private readonly cells = new Map<string, Item[]>();

  add(rect: Rect, item: Item): void {
    for (const key of this.keys(rect)) {
      const cell = this.cells.get(key);
      if (cell) cell.push(item);
      else this.cells.set(key, [item]);
    }
  }

  near(rect: Rect): Set<Item> {
    const found = new Set<Item>();
    for (const key of this.keys(rect)) for (const item of this.cells.get(key) ?? []) found.add(item);
    return found;
  }

  private *keys(rect: Rect): Generator<string> {
    for (let cx = Math.floor(rect.minX / CELL_M); cx <= Math.floor(rect.maxX / CELL_M); cx++) {
      for (let cy = Math.floor(rect.minY / CELL_M); cy <= Math.floor(rect.maxY / CELL_M); cy++)
        yield `${cx},${cy}`;
    }
  }
}
