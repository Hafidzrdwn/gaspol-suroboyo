import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { readLaunchOptions } from '../platform/launchOptions';
import { HomeScreen } from './screens/HomeScreen';

/** Lapangan uji untuk menyetel kendaraan, hanya lewat alamat debug. */
function Lab() {
  const [Loaded, setLoaded] = useState<ComponentType | null>(null);
  useEffect(() => {
    void import('./screens/LabScreen').then(({ LabScreen }) => setLoaded(() => LabScreen));
  }, []);
  return Loaded && <Loaded />;
}

export const App = () => (readLaunchOptions().scene === 'lab' ? <Lab /> : <HomeScreen />);
