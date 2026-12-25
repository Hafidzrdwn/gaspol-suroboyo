import type { GUI } from 'lil-gui';
import type { DriveSession } from '../game/driveSession';
import { SOLID_RULES } from '../sim/solidRules';

/** Bensin dan kondisi bisa digeser langsung, untuk mencoba SPBU, bengkel, dan derek. */
export function addConditionControls(gui: GUI, session: DriveSession): void {
  const folder = gui.addFolder('Bensin dan kondisi');
  const share = {
    get energy() {
      return session.state.energy;
    },
    set energy(value: number) {
      session.state.energy = value;
    },
  };
  folder.add(share, 'energy', 0, 1, 0.01).name('Bensin').listen();
  for (const [part, name] of [
    ['engine', 'Mesin'],
    ['tires', 'Ban'],
    ['body', 'Bodi'],
  ] as const) {
    const control = {
      get value() {
        return session.state.condition[part];
      },
      set value(value: number) {
        session.state.condition[part] = value;
      },
    };
    folder.add(control, 'value', 0, 1, 0.01).name(name).listen();
  }
  const set = (energy: number, level: number) => () => {
    session.state.energy = energy;
    Object.assign(session.state.condition, { engine: level, tires: level, body: level });
  };
  const actions = {
    drain: () => (session.state.energy = 0),
    stall: () => (session.state.condition.engine = 0),
    ruin: set(0, 0),
    restore: set(1, 1),
  };
  folder.add(actions, 'drain').name('Habiskan bensin');
  folder.add(actions, 'stall').name('Matikan mesin');
  folder.add(actions, 'ruin').name('Habiskan semuanya');
  folder.add(actions, 'restore').name('Pulihkan semuanya');
}

/** Momentum yang merobohkan tiang. Mobil 1.120 kg pada 30 km/jam punya sekitar 9.300. */
export function addSolidControls(gui: GUI): void {
  const folder = gui.addFolder('Ambang roboh (kg m/s)').close();
  folder.add(SOLID_RULES.streetLamp, 'toppleNs', 0, 30000, 500).name('Tiang lampu');
  folder.add(SOLID_RULES.trafficLight, 'toppleNs', 0, 30000, 500).name('Lampu merah');
}
