import {
  type ArtGroup,
  ATLAS,
  artOf,
  BANNERS,
  BILLBOARDS,
  BOARD_PARTS,
  type Cell,
  cellOf,
  POSTERS,
  SHOPS,
} from '../../world/signArt';
import { type Ctx, type Notice, paintBanner, paintPoster, paintShop } from './lettering';
import { paintBillboard, paintBoardPart, paintStreet } from './pictures';

interface Shop {
  name: string;
  line: string;
  board: string;
  ink: string;
}
const noticeOf = ({ name, line, board, ink }: Shop): Notice => ({ title: name, line, board, ink });

/** Semua papan kota di satu lembar. `scale` 1 berarti ukuran penuh `ATLAS`. */
export function paintSigns(ctx: Ctx, scale: number, streets: readonly string[]): void {
  const each = <Item>(
    group: ArtGroup,
    items: readonly Item[],
    paint: (cell: Cell, item: Item, n: number) => void,
  ) =>
    items.forEach((item, n) => {
      const cell = cellOf(artOf(group, n));
      ctx.save();
      ctx.beginPath();
      ctx.rect(cell.x, cell.y, cell.w, cell.h);
      ctx.clip();
      paint(cell, item, n);
      ctx.restore();
    });
  ctx.scale(scale, scale);
  each('board', BOARD_PARTS, (cell, part) => paintBoardPart(ctx, cell, part));
  each('shop', SHOPS, (cell, shop, n) => paintShop(ctx, cell, noticeOf(shop), shop.style, n));
  each('banner', BANNERS, (cell, banner) => paintBanner(ctx, cell, banner));
  each('billboard', BILLBOARDS, (cell, billboard) => paintBillboard(ctx, cell, billboard));
  each('poster', POSTERS, (cell, poster) => paintPoster(ctx, cell, poster));
  each('street', streets, (cell, street) => paintStreet(ctx, cell, street));
}

export const sheetSize = (scale: number) => ({
  width: Math.round(ATLAS.width * scale),
  height: Math.round(ATLAS.height * scale),
});
