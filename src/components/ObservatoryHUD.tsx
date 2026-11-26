import React from 'react';
import {
  Compass,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  formatElapsedTime,
  type PlayableStageNumber,
  type QuestState,
} from '../game/rules';
import type { VoicePersona } from '../services/aiClient';
import { ConstellationMap } from './ConstellationMap';

interface ObservatoryHUDProps {
  questState: QuestState;
  muted: boolean;
  voiceEnabled: boolean;
  isSpeaking: boolean;
  onReplayVoice?: (text: string, persona?: VoicePersona) => void;
  onJumpToStage?: (stage: PlayableStageNumber) => void;
  onToggleCameraFocus: () => void;
  onToggleVoice: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
}

export const ObservatoryHUD: React.FC<ObservatoryHUDProps> = ({
  questState,
  muted,
  voiceEnabled,
  isSpeaking,
  onReplayVoice,
  onJumpToStage,
  onToggleCameraFocus,
  onToggleVoice,
  onToggleMute,
  onTogglePause,
  onRestart,
}) => {
  const stageLabel =
    questState.phase === 'cache1'
      ? 'Этап 1 из 3 · Стальные чары'
      : questState.phase === 'cache2'
        ? 'Этап 2 из 3 · Шкатулка хамелеонов'
        : questState.phase === 'cache3'
          ? 'Этап 3 из 3 · Пазл и Патронус'
          : 'Орден Хранителей пробуждён';

  const focusLabel =
    questState.cameraFocus === 'room' ? 'Выручай-комната' : 'Зал со Шляпой';

  return (
    <header className="pointer-events-none absolute top-0 left-0 right-0 z-20 flex flex-wrap items-center justify-between gap-3 p-3 sm:p-5">
      {/* Weightless Cinema Glass Top Ribbon with Interactive Constellation Progress Map */}
      <div className="cinema-glass-ribbon pointer-events-auto flex flex-wrap items-center gap-3 rounded-xl px-3.5 py-2">
        <ConstellationMap
          questState={questState}
          onReplayVoice={onReplayVoice}
          onJumpToStage={onJumpToStage}
        />

        <span
          aria-hidden="true"
          className="hidden h-4 w-px bg-[#e6b85c]/28 sm:inline-block"
        />

        <span className="text-xs font-semibold tracking-wide text-[#f3e4bd] sm:text-sm whitespace-nowrap">
          {stageLabel}
        </span>

        <span
          aria-hidden="true"
          className="h-3.5 w-px bg-[#e6b85c]/24"
        />

        <span className="font-mono text-xs font-medium text-[#cbefff] tabular-nums">
          {formatElapsedTime(questState.elapsedSeconds)}
        </span>
      </div>

      {/* Right Control Cluster */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2">
        {questState.phase !== 'victory' && (
          <button
            type="button"
            onClick={onToggleCameraFocus}
            title="Переключить ракурс: Шляпа или Выручай-комната"
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#f3d082] ${
              questState.cameraFocus === 'room'
                ? 'border-[#e6b85c]/55 bg-[#241c10]/90 text-[#fff3cf] shadow-[inset_0_1px_0_rgba(255,243,207,0.22)]'
                : 'cinema-btn-obsidian text-[#f3e4bd]'
            }`}
          >
            <Compass className="h-3.5 w-3.5 text-[#f3d082]" aria-hidden="true" />
            <span className="hidden md:inline">{focusLabel}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleVoice}
          aria-label={voiceEnabled ? 'Отключить озвучку' : 'Включить озвучку'}
          className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#cbefff] ${
            voiceEnabled
              ? 'border-[#7dd3fc]/45 bg-[#0a1d3d]/90 text-[#cbefff] shadow-[inset_0_1px_0_rgba(203,239,255,0.2)]'
              : 'cinema-btn-obsidian text-[#9eb1cf]'
          }`}
        >
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">
            {isSpeaking ? 'Говорит…' : voiceEnabled ? 'Озвучка' : 'Без голоса'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Включить звук' : 'Выключить звук'}
          className="cinema-btn-obsidian inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-[#f3d082]"
        >
          {muted ? (
            <VolumeX className="h-4 w-4 text-rose-300" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4 text-[#e6b85c]" aria-hidden="true" />
          )}
        </button>

        {questState.phase !== 'victory' && (
          <button
            type="button"
            onClick={onTogglePause}
            aria-label="Пауза"
            className="cinema-btn-obsidian inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-[#f3d082]"
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={onRestart}
          aria-label="Начать сначала"
          title="Начать сначала"
          className="cinema-btn-obsidian inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-[#f3d082]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
};
