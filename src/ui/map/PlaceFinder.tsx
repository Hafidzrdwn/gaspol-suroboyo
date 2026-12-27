import type { TargetedKeyboardEvent } from 'preact';
import { shortRoadName } from '../../game/roadSign';
import { distanceTo, type Goal } from '../../world/placeSearch';
import { formatDistance } from '../formatDistance';
import styles from './PlaceFinder.module.css';
import { PlaceIcon } from './PlaceIcon';

export interface GoalGroup {
  title: string;
  goals: readonly Goal[];
}

interface FieldProps {
  text: string;
  onText(text: string): void;
  onFocus(): void;
  /** Enter memilih hasil teratas. */
  onSubmit(): void;
  /** Panah bawah pindah ke daftar. */
  onLeave(): void;
}

export function SearchField({ text, onText, onFocus, onSubmit, onLeave }: FieldProps) {
  const onKeyDown = (event: TargetedKeyboardEvent<HTMLInputElement>) => {
    // Esc pertama mengosongkan kolom, Esc berikutnya menutup peta.
    if (event.key === 'Escape' && text) onText('');
    else if (event.key === 'Enter') onSubmit();
    else if (event.key === 'ArrowDown') onLeave();
    else return;
    event.preventDefault();
  };
  return (
    <input
      class={styles.field}
      type="search"
      enterkeyhint="search"
      autocomplete="off"
      spellcheck={false}
      placeholder="Cari tempat atau jalan"
      aria-label="Cari tempat atau jalan"
      value={text}
      onInput={(event) => onText(event.currentTarget.value)}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
    />
  );
}

interface ChipProps {
  labels: readonly string[];
  chosen: string;
  onChoose(label: string): void;
}

/** Mengetuk jenis yang sudah terpilih membatalkannya. */
export function KindChips({ labels, chosen, onChoose }: ChipProps) {
  return (
    <fieldset class={styles.chips} aria-label="Jenis tempat">
      {labels.map((label) => (
        <button
          type="button"
          key={label}
          aria-pressed={label === chosen}
          onClick={() => onChoose(label === chosen ? '' : label)}
        >
          {label}
        </button>
      ))}
    </fieldset>
  );
}

interface ListProps {
  groups: readonly GoalGroup[];
  from: { x: number; y: number };
  selected: Goal | null;
  onSelect(goal: Goal): void;
}

/** Panah atas dan bawah berpindah antar baris. Dari baris teratas kembali ke kolom cari. */
function moveFocus(event: TargetedKeyboardEvent<HTMLElement>): void {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const rows = [...event.currentTarget.querySelectorAll('button')];
  const next = rows.indexOf(document.activeElement as HTMLButtonElement) + step;
  if (next >= 0) rows[next]?.focus();
  else event.currentTarget.closest('dialog')?.querySelector('input')?.focus();
}

export function GoalList({ groups, from, selected, onSelect }: ListProps) {
  if (groups.every(({ goals }) => goals.length === 0))
    return (
      <p class={styles.nothing} role="status">
        Tidak ketemu. Coba nama jalannya.
      </p>
    );
  return (
    <nav class={styles.list} aria-label="Daftar tujuan" onKeyDown={moveFocus}>
      {groups.map(({ title, goals }) => (
        <section key={title}>
          {title && <h3>{title}</h3>}
          <ul>
            {goals.map((goal) => (
              <li key={goal.id}>
                <button
                  type="button"
                  class={styles.row}
                  aria-pressed={goal.id === selected?.id}
                  onClick={() => onSelect(goal)}
                >
                  <PlaceIcon of={goal} />
                  <span class={styles.name}>
                    {goal.name}
                    {goal.road && <small>{shortRoadName(goal.road)}</small>}
                  </span>
                  <small>{formatDistance(distanceTo(goal, from))}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  );
}
