import React from 'react';
import {
  Award,
  Flame,
  Gamepad2,
  Link2,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Smartphone,
  Trophy,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ClimbMode,
  DifficultyMode,
  GameRecords,
  GameSettings,
  HUDState,
} from '../world/types';
import { formatSpeedrunTime } from './HUD';

interface MenuProps {
  hud: HUDState;
  settings: GameSettings;
  records: GameRecords;
  selectedClimbMode: ClimbMode;
  selectedDifficulty: DifficultyMode;
  onSelectClimbMode: (m: ClimbMode) => void;
  onSelectDifficulty: (d: DifficultyMode) => void;
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onGoToMenu: () => void;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onStartChallenge: (climbMode: ClimbMode, difficulty: DifficultyMode) => void;
}

export const Menu: React.FC<MenuProps> = ({
  hud,
  settings,
  records,
  selectedClimbMode,
  selectedDifficulty,
  onSelectClimbMode,
  onSelectDifficulty,
  onStart,
  onResume,
  onRestart,
  onGoToMenu,
  onUpdateSettings,
  onStartChallenge,
}) => {
  if (hud.phase === 'playing') return null;

  const cardClass =
    settings.graphicsQuality === 'ultra'
      ? 'bg-slate-950/95 border-slate-700'
      : 'bg-slate-950/82 backdrop-blur-md border-white/15';

  // ===========================================================================
  // 1. MAIN START MENU
  // ===========================================================================
  if (hud.phase === 'menu') {
    const selectedBestTime =
      selectedClimbMode === 'solo'
        ? selectedDifficulty === 'raiz'
          ? records.bestTimeSoloRaiz
          : records.bestTimeSoloTreino
        : selectedDifficulty === 'raiz'
          ? records.bestTimeChainRaiz
          : records.bestTimeChainTreino;

    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto bg-gradient-to-b from-slate-950/55 via-slate-950/35 to-slate-950/80">
        <div
          className={`w-full max-w-lg landscape:max-w-2xl rounded-3xl border p-4 sm:p-5 landscape:py-3 landscape:px-5 shadow-2xl my-auto ${cardClass}`}
        >
          {/* Title Emblem */}
          <div className="text-center mb-3 landscape:mb-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-orange-500/20 border border-orange-400/40 text-orange-300 text-[10px] sm:text-[11px] font-bold tracking-wider uppercase mb-1">
              <Link2 className="w-3.5 h-3.5" />
              <span>Escalada Vertical 3D • 60 FPS</span>
            </div>
            <h1 className="text-4xl sm:text-5xl landscape:text-3xl font-black italic tracking-tighter bg-gradient-to-r from-orange-400 via-amber-300 to-sky-400 bg-clip-text text-transparent drop-shadow">
              CHAINED UP!
            </h1>
            <p className="text-xs sm:text-sm landscape:text-xs text-slate-300 mt-0.5">
              Suba até os <span className="text-amber-300 font-bold">200m</span> desviando das 8 pegadinhas troll!
            </p>
          </div>

          {/* Mode Selectors Grid — side-by-side on mobile landscape */}
          <div className="grid grid-cols-1 landscape:grid-cols-2 gap-3 landscape:gap-3">
            {/* Climb Mode */}
            <div>
              <p className="text-[11px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                1. Modo de Escalada
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onSelectClimbMode('solo')}
                  className={`rounded-2xl border p-2.5 sm:p-3 landscape:p-2 text-left transition active:scale-[0.98] ${
                    selectedClimbMode === 'solo'
                      ? 'bg-sky-500/25 border-sky-400 text-white shadow-lg'
                      : 'bg-slate-900/70 border-slate-700/80 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-extrabold text-xs sm:text-sm">
                    <User className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>Solo</span>
                  </div>
                  <p className="text-[10px] sm:text-[11px] text-slate-300/90 mt-0.5 leading-snug">
                    Parkour clássico, sem corrente e máxima leveza.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectClimbMode('chain')}
                  className={`rounded-2xl border p-2.5 sm:p-3 landscape:p-2 text-left transition active:scale-[0.98] ${
                    selectedClimbMode === 'chain'
                      ? 'bg-orange-500/25 border-orange-400 text-white shadow-lg'
                      : 'bg-slate-900/70 border-slate-700/80 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-extrabold text-xs sm:text-sm">
                    <Link2 className="w-4 h-4 text-orange-400 shrink-0" />
                    <span>Corrente + Bot</span>
                  </div>
                  <p className="text-[10px] sm:text-[11px] text-slate-300/90 mt-0.5 leading-snug">
                    Corrente 5m com Bot e resgate mútuo!
                  </p>
                </button>
              </div>
            </div>

            {/* Difficulty */}
            <div>
              <p className="text-[11px] uppercase tracking-wider font-bold text-slate-400 mb-1">
                2. Dificuldade
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onSelectDifficulty('treino')}
                  className={`rounded-2xl border p-2.5 sm:p-3 landscape:p-2 text-left transition active:scale-[0.98] ${
                    selectedDifficulty === 'treino'
                      ? 'bg-emerald-500/25 border-emerald-400 text-white shadow-lg'
                      : 'bg-slate-900/70 border-slate-700/80 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-extrabold text-xs sm:text-sm">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Modo Treino</span>
                  </div>
                  <p className="text-[10px] sm:text-[11px] text-slate-300/90 mt-0.5 leading-snug">
                    Checkpoints a cada 50m + retorno rápido.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectDifficulty('raiz')}
                  className={`rounded-2xl border p-2.5 sm:p-3 landscape:p-2 text-left transition active:scale-[0.98] ${
                    selectedDifficulty === 'raiz'
                      ? 'bg-rose-500/25 border-rose-400 text-white shadow-lg'
                      : 'bg-slate-900/70 border-slate-700/80 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-extrabold text-xs sm:text-sm">
                    <Flame className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>Modo Raiz</span>
                  </div>
                  <p className="text-[10px] sm:text-[11px] text-slate-300/90 mt-0.5 leading-snug">
                    Sem checkpoints! Caiu, desce até onde bater.
                  </p>
                </button>
              </div>
            </div>
          </div>

          {/* Personal Records Strip + Primary CTA */}
          <div className="mt-3 landscape:mt-2.5 flex flex-col landscape:flex-row landscape:items-center gap-2.5">
            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 px-3.5 py-2 flex items-center justify-between gap-3 text-xs landscape:flex-1">
              <span className="flex items-center gap-1.5 text-amber-300 font-bold">
                <Trophy className="w-4 h-4 shrink-0" />
                Recorde: {records.bestAltitude.toFixed(1)}m
              </span>
              <span className="text-slate-300 font-mono">
                200m:{' '}
                <strong className="text-sky-300">
                  {selectedBestTime !== null
                    ? formatSpeedrunTime(selectedBestTime)
                    : '--:--.--'}
                </strong>
              </span>
            </div>

            <button
              type="button"
              onClick={onStart}
              className="w-full landscape:w-auto landscape:px-7 rounded-2xl bg-gradient-to-r from-orange-500 via-amber-500 to-emerald-500 py-3 landscape:py-2.5 font-black text-base text-slate-950 tracking-wide shadow-xl flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer shrink-0"
            >
              <Play className="w-5 h-5 fill-slate-950" />
              <span>ESCALAR AGORA</span>
            </button>
          </div>

          {/* Controls hint */}
          <div className="mt-2.5 landscape:mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
            <span className="flex items-center gap-1">
              <Smartphone className="w-3.5 h-3.5 text-sky-400" />
              Touch (Joystick + Arrastar)
            </span>
            <span className="flex items-center gap-1">
              <Gamepad2 className="w-3.5 h-3.5 text-emerald-400" />
              Controle Bluetooth Auto
            </span>
          </div>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // 2. PAUSE MENU
  // ===========================================================================
  if (hud.phase === 'paused') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/70 overflow-y-auto">
        <div
          className={`w-full max-w-md rounded-3xl border p-5 shadow-2xl my-auto ${cardClass}`}
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-2xl font-black text-white flex items-center gap-2">
              <Sliders className="w-5 h-5 text-amber-400" />
              <span>PAUSADO</span>
            </h2>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-800 text-sky-300">
              {hud.altitude.toFixed(1)}m • {hud.falls} quedas
            </span>
          </div>

          <div className="space-y-4">
            {/* Camera Sensitivity */}
            <div>
              <div className="flex justify-between text-xs font-bold text-slate-300 mb-1">
                <span>Sensibilidade da Câmera</span>
                <span className="text-sky-300">
                  {settings.cameraSensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.0}
                step={0.1}
                value={settings.cameraSensitivity}
                onChange={(e) =>
                  onUpdateSettings({
                    cameraSensitivity: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-sky-400 h-2 bg-slate-800 rounded-lg cursor-pointer"
              />
            </div>

            {/* Graphics Quality */}
            <div>
              <p className="text-xs font-bold text-slate-300 mb-1.5">
                Qualidade Gráfica (Pixel Ratio)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ graphicsQuality: 'ultra' })
                  }
                  className={`rounded-xl border py-2 text-xs font-bold transition ${
                    settings.graphicsQuality === 'ultra'
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  Ultra-Leve (1.0x)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ graphicsQuality: 'balanced' })
                  }
                  className={`rounded-xl border py-2 text-xs font-bold transition ${
                    settings.graphicsQuality === 'balanced'
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  Balanceado (1.5x)
                </button>
              </div>
            </div>

            {/* Audio & Touch Toggles */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdateSettings({ muted: !settings.muted })}
                className="rounded-xl border border-slate-700 bg-slate-900 py-2.5 px-3 text-xs font-bold flex items-center justify-center gap-1.5 text-slate-200"
              >
                {settings.muted ? (
                  <>
                    <VolumeX className="w-4 h-4 text-rose-400" />
                    <span>Som: OFF</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4 text-emerald-400" />
                    <span>Som: ON</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ forceShowTouch: !settings.forceShowTouch })
                }
                className="rounded-xl border border-slate-700 bg-slate-900 py-2.5 px-3 text-xs font-bold flex items-center justify-center gap-1.5 text-slate-200"
              >
                <Smartphone className="w-4 h-4 text-sky-400" />
                <span>
                  Touch: {settings.forceShowTouch ? 'Sempre' : 'Auto'}
                </span>
              </button>
            </div>
          </div>

          {/* Actions */}
          <div className="mt-5 space-y-2">
            <button
              type="button"
              onClick={onResume}
              className="w-full rounded-2xl bg-emerald-500 py-3 font-black text-slate-950 text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition"
            >
              <Play className="w-4 h-4 fill-slate-950" />
              <span>CONTINUAR</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onRestart}
                className="rounded-xl border border-amber-400/50 bg-amber-500/15 py-2.5 text-xs font-bold text-amber-200 flex items-center justify-center gap-1.5 active:scale-[0.98]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reiniciar Rápido</span>
              </button>
              <button
                type="button"
                onClick={onGoToMenu}
                className="rounded-xl border border-slate-600 bg-slate-800/80 py-2.5 text-xs font-bold text-slate-200 active:scale-[0.98]"
              >
                Trocar Modo
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // 3. VICTORY SCREEN AT 200m!
  // ===========================================================================
  const nextChallengeClimb: ClimbMode =
    hud.climbMode === 'solo' ? 'chain' : 'chain';
  const nextChallengeDiff: DifficultyMode =
    hud.difficulty === 'treino' ? 'raiz' : 'raiz';
  const challengeLabel =
    hud.climbMode === 'solo'
      ? 'Desafiar Corrente + Bot (Raiz)'
      : hud.difficulty === 'treino'
        ? 'Tentar no Modo Raiz!'
        : 'Subir novamente no Modo Raiz';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/65 overflow-y-auto">
      <div
        className={`w-full max-w-md rounded-3xl border p-5 sm:p-6 shadow-2xl text-center my-auto ${cardClass}`}
      >
        <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-400/20 border border-amber-300/50 flex items-center justify-center mb-3">
          <Award className="w-8 h-8 text-amber-300" />
        </div>

        <h2 className="text-3xl font-black tracking-tight text-white">
          TOPO ALCANÇADO!
        </h2>
        <p className="text-xs sm:text-sm text-emerald-300 font-bold mt-0.5">
          Meta V1 de 200 metros concluída!
        </p>

        {hud.isNewBestTime && (
          <div className="inline-block mt-2 px-3 py-0.5 rounded-full bg-amber-400 text-slate-950 text-xs font-black tracking-wide">
            NOVO RECORDE PESSOAL!
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3">
            <p className="text-[11px] text-slate-400 uppercase font-bold">
              Tempo Final
            </p>
            <p className="text-xl font-mono font-black text-sky-300 mt-0.5">
              {formatSpeedrunTime(hud.elapsedTime)}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3">
            <p className="text-[11px] text-slate-400 uppercase font-bold">
              Quedas
            </p>
            <p className="text-xl font-black text-orange-300 mt-0.5">
              {hud.falls}
            </p>
          </div>
        </div>

        <p className="mt-2.5 text-xs text-slate-400">
          Modo:{' '}
          <strong className="text-white">
            {hud.climbMode === 'chain' ? 'Corrente + Bot' : 'Solo'}
          </strong>{' '}
          •{' '}
          <strong className="text-white">
            {hud.difficulty === 'raiz' ? 'Modo Raiz' : 'Modo Treino'}
          </strong>
        </p>

        <div className="mt-5 space-y-2">
          <button
            type="button"
            onClick={onRestart}
            className="w-full rounded-2xl bg-gradient-to-r from-emerald-400 to-sky-400 py-3 font-black text-slate-950 text-sm active:scale-[0.98] transition"
          >
            JOGAR NOVAMENTE
          </button>

          <button
            type="button"
            onClick={() =>
              onStartChallenge(nextChallengeClimb, nextChallengeDiff)
            }
            className="w-full rounded-2xl border border-orange-400/60 bg-orange-500/20 py-2.5 font-bold text-orange-200 text-xs active:scale-[0.98] transition"
          >
            {challengeLabel}
          </button>

          <button
            type="button"
            onClick={onGoToMenu}
            className="w-full rounded-xl bg-slate-800/80 py-2 text-xs font-semibold text-slate-300"
          >
            Voltar ao Menu Inicial
          </button>
        </div>
      </div>
    </div>
  );
};
