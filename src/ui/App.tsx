import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { readLaunchOptions } from '../platform/launchOptions';
import { TitleScreen } from './screens/TitleScreen';

const { scene } = readLaunchOptions();

/** Three.js dan lapangan uji diunduh hanya saat dibutuhkan. */
function LabLoader() {
  const [Screen, setScreen] = useState<ComponentType | null>(null);
  useEffect(() => {
    import('./screens/LabScreen').then(({ LabScreen }) => setScreen(() => LabScreen));
  }, []);
  return Screen && <Screen />;
}

export function App() {
  return scene === 'lab' ? <LabLoader /> : <TitleScreen />;
}
