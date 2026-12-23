import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { readLaunchOptions } from '../platform/launchOptions';
import { TitleScreen } from './screens/TitleScreen';

type Screen = 'title' | 'city' | 'lab';

/** Three.js dan dunianya diunduh hanya saat dibutuhkan. */
const SCREENS: Record<Exclude<Screen, 'title'>, () => Promise<ComponentType>> = {
  city: () => import('./screens/CityScreen').then(({ CityScreen }) => CityScreen),
  lab: () => import('./screens/LabScreen').then(({ LabScreen }) => LabScreen),
};

function LazyScreen({ load }: { load: () => Promise<ComponentType> }) {
  const [Loaded, setLoaded] = useState<ComponentType | null>(null);
  useEffect(() => {
    load().then((component) => setLoaded(() => component));
  }, [load]);
  return Loaded && <Loaded />;
}

export function App() {
  const [screen, setScreen] = useState<Screen>(readLaunchOptions().scene ?? 'title');
  if (screen === 'title') return <TitleScreen onStart={() => setScreen('city')} />;
  return <LazyScreen load={SCREENS[screen]} />;
}
