import { useEffect, useRef } from 'preact/hooks';
import type { CityGame } from '../../game/cityGame';
import { PlaceLabels as Labels, MAX_LABELS, type PlaceLabel } from '../../game/placeLabels';
import { settings } from '../../game/saveGame';
import styles from './PlaceLabels.module.css';

function draw(node: HTMLElement, { front, right, below, opacity }: PlaceLabel, layer: HTMLElement): void {
  const text = front?.place.short ?? '';
  if (node.textContent !== text) node.textContent = text;
  node.style.opacity = opacity.toFixed(2);
  if (opacity === 0) return;
  const [x, y] = [right * layer.clientWidth, below * layer.clientHeight];
  node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
}

/** Nama tempat di atas gedungnya. Tiga elemen yang sama dipakai terus, digeser tiap frame. */
export function PlaceLabels({ game: { drive, places, city } }: { game: CityGame }) {
  const layer = useRef<HTMLDivElement>(null);
  const isOn = settings.value.placeNames !== 'off';
  useEffect(() => {
    const { current } = layer;
    if (!current) return;
    const nodes = [...current.children] as HTMLElement[];
    const labels = new Labels(places, city.map.roofs);
    drive.onDrawn = (dt) => {
      labels.update(drive.view.camera, current, settings.peek().placeNames, dt);
      for (const [i, label] of labels.shown.entries()) draw(nodes[i]!, label, current);
    };
    return () => {
      drive.onDrawn = () => {};
    };
  }, [drive, places, isOn]);
  if (!isOn) return null;
  return (
    <div ref={layer} class={styles.layer} aria-hidden="true">
      {Array.from({ length: MAX_LABELS }, (_, slot) => (
        <span key={slot} class={styles.label} />
      ))}
    </div>
  );
}
