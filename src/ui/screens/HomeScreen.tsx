import { useEffect, useState } from 'preact/hooks';
import { cityStatus, panel, playing } from '../gameState';
import { AboutScreen } from './AboutScreen';
import type { CityStage } from './CityStage';
import { SettingsScreen } from './SettingsScreen';
import { TitleScreen } from './TitleScreen';

/** Layar judul tampil dulu, lalu Three.js dan kotanya menyusul di latar. */
export function HomeScreen() {
  const [Stage, setStage] = useState<typeof CityStage | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (Stage) return;
    import('./CityStage').then(
      (loaded) => setStage(() => loaded.CityStage),
      () => {
        cityStatus.value = { ...cityStatus.value, state: 'failed' };
      },
    );
  }, [attempt]);
  const retry = () => {
    cityStatus.value = { ...cityStatus.value, state: 'loading' };
    setAttempt(attempt + 1);
  };
  const isDriving = playing.value && cityStatus.value.state === 'ready';
  return (
    <>
      {Stage && <Stage attempt={attempt} />}
      {!isDriving && <TitleScreen onRetry={retry} />}
      {panel.value === 'settings' && <SettingsScreen />}
      {panel.value === 'about' && <AboutScreen />}
    </>
  );
}
