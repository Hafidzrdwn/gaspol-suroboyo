import { ICON_BOX, labelOf, type Marked, pathOf, toneOf } from './placeIcons';

export function PlaceIcon({ of: place }: { of: Marked }) {
  const { fill, glyph } = toneOf(place);
  return (
    <svg viewBox="-5 -5 25 25" width="32" height="32" role="img" aria-label={labelOf(place)}>
      <circle cx={ICON_BOX / 2} cy={ICON_BOX / 2} r="12" fill={fill} />
      <path d={pathOf(place)} fill={glyph} />
    </svg>
  );
}
