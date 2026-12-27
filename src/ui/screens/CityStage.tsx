import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type City, loadCity } from '../../game/city';
import { type CityGame, openCityGame } from '../../game/cityGame';
import { roadSign } from '../../game/roadSign';
import { lastDrive } from '../../game/saveGame';
import { readLaunchOptions } from '../../platform/launchOptions';
import { TouchControls } from '../controls/TouchControls';
import { cityStatus, panel, playing, togglePanel } from '../gameState';
import { Hud } from '../hud/Hud';
import { PlaceLabels } from '../hud/PlaceLabels';
import { createCityDrawing } from '../map/cityDrawing';
import { MiniMap } from '../map/MiniMap';
import styles from './DriveView.module.css';
import { MapScreen } from './MapScreen';
import { PauseMenu } from './PauseMenu';

function useCity(attempt: number): City | null {
  const [city, setCity] = useState<City | null>(null);
  useEffect(() => {
    let isCurrent = true;
    cityStatus.value = { progress: 0, state: 'loading', roadName: '' };
    const onProgress = (progress: number) => {
      if (isCurrent) cityStatus.value = { ...cityStatus.value, progress };
    };
    loadCity(onProgress, lastDrive()?.position ?? null).then(
      (loaded) => isCurrent && setCity(loaded),
      () => {
        if (isCurrent) cityStatus.value = { ...cityStatus.value, state: 'failed' };
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [attempt]);
  return city;
}

function openDebugPanel({ drive, city }: CityGame): () => void {
  let isClosed = false;
  let close = () => {};
  void import('../../debug/panel').then(({ createDebugPanel }) => {
    if (!isClosed) close = createDebugPanel(drive, city);
  });
  return () => {
    isClosed = true;
    close();
  };
}

/** Menyelaraskan fase permainan dengan layar yang sedang terbuka. */
function usePhase(game: CityGame | null): void {
  const isPlaying = playing.value;
  const opened = panel.value;
  useLayoutEffect(() => {
    if (!game) return;
    game.drive.covered = opened === 'map';
    if (!isPlaying) game.drive.setPhase('title');
    else game.drive.setPhase(opened ? 'pause' : 'drive');
    if (opened === 'map') game.hints.used('map');
  }, [game, isPlaying, opened]);
}

function Cockpit({ game }: { game: CityGame }) {
  const drawing = useMemo(() => createCityDrawing(game.city.map), [game]);
  if (!playing.value) return null;
  const openMap = () => togglePanel('map');
  const close = () => {
    panel.value = null;
  };
  return (
    <>
      <PlaceLabels game={game} />
      <Hud
        miniMap={<MiniMap game={game} drawing={drawing} onOpen={openMap} />}
        onMenu={() => togglePanel('menu')}
        pads={game.drive.input.touch.pads}
      />
      {panel.value === null && <TouchControls touch={game.drive.input.touch} />}
      {panel.value === 'menu' && <PauseMenu game={game} />}
      {panel.value === 'map' && <MapScreen game={game} drawing={drawing} onClose={close} />}
    </>
  );
}

/** Kota 3D di belakang layar judul dan selama berkendara. */
export function CityStage({ attempt }: { attempt: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<CityGame | null>(null);
  const city = useCity(attempt);
  useEffect(() => {
    if (!city || !canvas.current) return;
    const opened = openCityGame(canvas.current, city);
    opened.drive.onRequest = (request) => {
      if (playing.peek()) togglePanel(request);
    };
    const closeDebug = readLaunchOptions().debug ? openDebugPanel(opened) : () => {};
    cityStatus.value = { ...cityStatus.value, progress: 1 };
    let isCurrent = true;
    void opened.drive.prepare().then(() => {
      if (!isCurrent) return;
      setGame(opened);
      cityStatus.value = { progress: 1, state: 'ready', roadName: roadSign.peek() };
    });
    return () => {
      isCurrent = false;
      closeDebug();
      opened.close();
    };
  }, [city]);
  usePhase(game);
  return (
    <div class={styles.screen}>
      <canvas ref={canvas} class={styles.canvas} />
      {game && <Cockpit game={game} />}
    </div>
  );
}
