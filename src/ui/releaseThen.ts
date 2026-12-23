/** Tombol HUD melepas fokus setelah diklik, supaya spasi tetap menjadi rem tangan. */
export const releaseThen = (act: () => void) => (event: MouseEvent) => {
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.blur();
  act();
};
