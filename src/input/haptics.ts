import { lastDevice } from './driverInput';

export interface Rumble {
  /** Motor berat dan ringan di gamepad, 0 sampai 1. */
  strong: number;
  weak: number;
  ms: number;
}

/** Getaran di alat yang sedang dipakai. Getaran kecil tidak memotong yang lebih kuat. */
export class Haptics {
  isOn = true;
  private strength = 0;
  private busyUntilMs = 0;

  play({ strong, weak, ms }: Rumble): void {
    if (!this.isOn) return;
    const now = performance.now();
    const strength = strong + weak / 2;
    if (now < this.busyUntilMs && strength < this.strength) return;
    this.strength = strength;
    this.busyUntilMs = now + ms;
    if (lastDevice.value === 'gamepad') shakePad(strong, weak, ms);
    // Safari di iPhone tidak punya `vibrate`. HP hanya bisa diatur lamanya, bukan kuatnya.
    else if (lastDevice.value === 'touch' && 'vibrate' in navigator) navigator.vibrate(ms);
  }
}

function shakePad(strongMagnitude: number, weakMagnitude: number, duration: number): void {
  const pad = navigator.getGamepads?.().find((candidate) => candidate?.connected);
  // Firefox dan sebagian gamepad tidak punya motor getar yang bisa dipakai.
  pad?.vibrationActuator
    ?.playEffect?.('dual-rumble', { duration, strongMagnitude, weakMagnitude })
    .catch(() => {});
}
