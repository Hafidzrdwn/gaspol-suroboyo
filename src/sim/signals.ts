export type SignalColor = 'red' | 'yellow' | 'green';

const SHORT_CYCLE_S = 60;
const LONG_CYCLE_S = 80;
const YELLOW_S = 3;
const ALL_RED_S = 2;

/** Warna lampu untuk satu fase. Fase menyala bergantian dalam satu putaran. */
export function signalColor(phase: number, phases: number, seconds: number): SignalColor {
  const turn = (phases > 2 ? LONG_CYCLE_S : SHORT_CYCLE_S) / phases;
  const since = (seconds % (turn * phases)) - phase * turn;
  if (since < 0 || since >= turn - ALL_RED_S) return 'red';
  return since >= turn - ALL_RED_S - YELLOW_S ? 'yellow' : 'green';
}
