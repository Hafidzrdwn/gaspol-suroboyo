import { useEffect, useState } from 'preact/hooks';
import { type City, loadCity } from '../../game/city';
import { Drive } from '../../game/drive';
import { readLaunchOptions } from '../../platform/launchOptions';
import styles from './CityScreen.module.css';
import { DriveView } from './DriveView';

function openCity(canvas: HTMLCanvasElement, city: City) {
  const drive = new Drive(canvas, city.scene, city.world);
  let closePanel = () => {};
  let closed = false;
  if (readLaunchOptions().debug) {
    void import('../../debug/panel').then(({ createDebugPanel }) => {
      if (!closed) closePanel = createDebugPanel(drive, city);
    });
  }
  const close = () => {
    closed = true;
    closePanel();
    city.streamer.close();
  };
  return { drive, close };
}

export function CityScreen() {
  const [city, setCity] = useState<City | null>(null);
  const [progress, setProgress] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setFailed(false);
    setProgress(0);
    loadCity((share) => current && setProgress(share)).then(
      (loaded) => current && setCity(loaded),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  if (city) return <DriveView open={(canvas) => openCity(canvas, city)} />;
  return (
    <main class={styles.loading}>
      {failed ? (
        <>
          <p>Peta gagal dimuat. Periksa koneksi internet.</p>
          <button type="button" class={styles.retry} onClick={() => setAttempt(attempt + 1)}>
            Coba lagi
          </button>
        </>
      ) : (
        <>
          <p>Memuat Surabaya</p>
          <progress class={styles.bar} max={1} value={progress} aria-label="Memuat peta" />
        </>
      )}
      <small class={styles.credit}>Data peta © Kontributor OpenStreetMap</small>
    </main>
  );
}
