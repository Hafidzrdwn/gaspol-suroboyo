import { useMemo, useRef, useState } from 'preact/hooks';
import type { CityGame } from '../../game/cityGame';
import { doorOf, type Goal } from '../../world/placeSearch';
import { Panel } from '../components/Panel';
import type { CityDrawing } from '../map/cityDrawing';
import { MapCanvas } from '../map/MapCanvas';
import { type GoalGroup, GoalList, KindChips, SearchField } from '../map/PlaceFinder';
import styles from './MapScreen.module.css';
import { RouteActions } from './RouteActions';

interface MapScreenProps {
  game: CityGame;
  drawing: CityDrawing;
  onClose(): void;
}

const isKind =
  (...kinds: Goal['kind'][]) =>
  ({ kind }: Goal) =>
    kinds.includes(kind);
const KINDS: Record<string, (goal: Goal) => boolean> = {
  SPBU: isKind('fuel'),
  Bengkel: isKind('repair'),
  Kafe: isKind('cafe'),
  Mal: isKind('mall'),
  Hotel: isKind('hotel'),
  Landmark: (goal) => goal.isLandmark || goal.kind === 'monument',
};
/** Yang tampil sebelum mencari apa pun. */
const FIRST_KINDS = ['Landmark', 'SPBU', 'Bengkel'];

const MapCredit = () => (
  <a class={styles.credit} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
    © kontributor OpenStreetMap
  </a>
);

function useFinder({ search, drive }: CityGame) {
  const from = drive.session.visual;
  const [text, setText] = useState('');
  const [kind, setKind] = useState('');
  /** Di layar kecil, daftar menutupi peta selama mencari. */
  const [isBrowsing, setIsBrowsing] = useState(false);
  const groups = useMemo((): GoalGroup[] => {
    if (text.trim()) return [{ title: '', goals: search.find(text, from) }];
    const titles = kind ? [kind] : FIRST_KINDS;
    return titles.map((title) => ({ title, goals: search.pick(KINDS[title]!, from) }));
  }, [text, kind]);
  const browse = (nextText: string, nextKind: string) => {
    setText(nextText);
    setKind(nextKind);
    setIsBrowsing(Boolean(nextText || nextKind));
  };
  return { from, text, kind, groups, isBrowsing, setIsBrowsing, browse };
}

/** Peta seluruh kota: cari tujuan, lihat rutenya, lalu ikuti atau langsung pindah. */
export function MapScreen({ game, drawing, onClose }: MapScreenProps) {
  const { from, text, kind, groups, isBrowsing, setIsBrowsing, browse } = useFinder(game);
  const [selected, setSelected] = useState<Goal | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const plan = useMemo(() => selected && game.guide.plan(from, doorOf(selected)), [selected]);
  const focusOn = (target: string) => body.current?.querySelector<HTMLElement>(target)?.focus();
  const select = (goal: Goal) => {
    setSelected(goal);
    setIsBrowsing(false);
  };
  const submit = () => {
    const first = groups[0]?.goals[0];
    if (!text.trim() || !first) return;
    select(first);
    // Tombolnya baru bisa dipilih setelah rutenya ada.
    requestAnimationFrame(() => focusOn('[data-follow]'));
  };
  const field = (
    <SearchField
      text={text}
      onText={(next) => browse(next, '')}
      onFocus={() => setIsBrowsing(Boolean(text || kind))}
      onSubmit={submit}
      onLeave={() => focusOn('nav button')}
    />
  );
  return (
    <Panel title="Peta" heading={field} shape="full" closeLabel="Tutup" closeKey="KeyM" onClose={onClose}>
      <div ref={body} class={styles.body} data-browsing={isBrowsing} data-typing={text !== ''}>
        <KindChips labels={Object.keys(KINDS)} chosen={kind} onChoose={(next) => browse('', next)} />
        <GoalList key={text + kind} groups={groups} from={from} selected={selected} onSelect={select} />
        <RouteActions
          {...{ game, selected, onClose }}
          lengthM={plan?.lengthM ?? null}
          onClear={() => setSelected(null)}
        />
        <div class={styles.map}>
          <MapCanvas
            {...{ game, drawing, selected }}
            route={selected ? (plan?.points ?? null) : game.guide.ahead}
            onSelect={select}
          />
          <MapCredit />
        </div>
      </div>
    </Panel>
  );
}
