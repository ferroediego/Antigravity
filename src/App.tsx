import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  GameEngine,
  loadRecords,
  loadSettings,
} from './engine/GameEngine';
import {
  ClimbMode,
  DifficultyMode,
  GameRecords,
  GameSettings,
  HUDState,
} from './world/types';
import { HUD } from './ui/HUD';
import { Menu } from './ui/Menu';

const INITIAL_HUD: HUDState = {
  phase: 'menu',
  climbMode: 'solo',
  difficulty: 'treino',
  altitude: 0,
  maxSessionAltitude: 0,
  bestAltitude: 0,
  elapsedTime: 0,
  falls: 0,
  zoneName: 'Zona 1: Ferro-Velho Suspenso',
  currentCheckpointAlt: 0,
  currentCheckpointName: 'Base da Sucata (0m)',
  chainTension: 0,
  botState: 'FOLLOW',
  anchorTimer: 0,
  activeDevice: 'touch',
  fps: 60,
  activeCollidersCount: 0,
  isNewBestTime: false,
  checkpointFlash: null,
  trapAlert: null,
};

export const App: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [records, setRecords] = useState<GameRecords>(() => loadRecords());
  const [hud, setHud] = useState<HUDState>(() => ({
    ...INITIAL_HUD,
    bestAltitude: loadRecords().bestAltitude,
  }));
  const [selectedClimbMode, setSelectedClimbMode] = useState<ClimbMode>('chain');
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyMode>('treino');

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new GameEngine(el, settings, (nextHud) => {
      setHud(nextHud);
      if (
        (nextHud.phase === 'victory' || nextHud.phase === 'menu') &&
        engineRef.current
      ) {
        setRecords({ ...engineRef.current.getRecords() });
      }
    });
    engineRef.current = engine;
    setRecords({ ...engine.getRecords() });

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startGame(selectedClimbMode, selectedDifficulty);
  }, [selectedClimbMode, selectedDifficulty]);

  const handleStartChallenge = useCallback(
    (climbMode: ClimbMode, difficulty: DifficultyMode) => {
      setSelectedClimbMode(climbMode);
      setSelectedDifficulty(difficulty);
      engineRef.current?.startGame(climbMode, difficulty);
    },
    []
  );

  const handlePause = useCallback(() => {
    engineRef.current?.setPaused(true);
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.setPaused(false);
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.restartRun();
  }, []);

  const handleGoToMenu = useCallback(() => {
    engineRef.current?.goToMenu();
    if (engineRef.current) {
      setRecords({ ...engineRef.current.getRecords() });
    }
  }, []);

  const handleReturnCheckpoint = useCallback(() => {
    engineRef.current?.returnToCheckpoint();
  }, []);

  const handleUpdateSettings = useCallback((partial: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.updateSettings(partial);
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => {
      const nextMuted = !prev.muted;
      engineRef.current?.updateSettings({ muted: nextMuted });
      return { ...prev, muted: nextMuted };
    });
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950">
      {/* Three.js WebGL Fullscreen Mount */}
      <div
        ref={mountRef}
        className="fixed inset-0 w-full h-full touch-none"
      />

      {/* Gameplay HUD & Touch Overlay */}
      {hud.phase === 'playing' && engineRef.current && (
        <HUD
          hud={hud}
          settings={settings}
          inputManager={engineRef.current.inputManager}
          onPause={handlePause}
          onToggleMute={handleToggleMute}
          onReturnCheckpoint={handleReturnCheckpoint}
        />
      )}

      {/* Main Menu, Pause & Victory Modals */}
      <Menu
        hud={hud}
        settings={settings}
        records={records}
        selectedClimbMode={selectedClimbMode}
        selectedDifficulty={selectedDifficulty}
        onSelectClimbMode={setSelectedClimbMode}
        onSelectDifficulty={setSelectedDifficulty}
        onStart={handleStart}
        onResume={handleResume}
        onRestart={handleRestart}
        onGoToMenu={handleGoToMenu}
        onUpdateSettings={handleUpdateSettings}
        onStartChallenge={handleStartChallenge}
      />
    </div>
  );
};

export default App;
