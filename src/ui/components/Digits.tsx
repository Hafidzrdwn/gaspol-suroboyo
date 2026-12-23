import styles from './Digits.module.css';

/** Teks berangka yang tidak bergoyang: tiap digit punya kotak selebar tetap. */
export function Digits({ text }: { text: string }) {
  return (
    <span class={styles.digits}>
      {[...text].map((character, place) => (
        <span key={place} class={/[\d ]/.test(character) ? styles.digit : undefined}>
          {character}
        </span>
      ))}
    </span>
  );
}
