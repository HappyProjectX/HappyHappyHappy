import React from 'react';
import { Home, Play, RotateCcw } from 'lucide-react';
import { FiligreeCorners, FiligreeDivider } from './CinematographicFrame';

interface PauseModalProps {
  paused: boolean;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  paused,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  if (!paused) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#02050f]/80 p-4"
    >
      <div className="cinema-glass relative w-full max-w-sm rounded-2xl p-6 text-center">
        <FiligreeCorners tone="gold" size="md" />

        <h2
          id="pause-title"
          className="font-display cinema-gold-title text-2xl font-bold"
        >
          Пауза
        </h2>
        <FiligreeDivider className="my-3" />
        <p className="text-sm leading-relaxed text-[#c5d4ec]">
          Звёзды обсерватории и северное сияние ждут возвращения Миланы и Насти.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={onResume}
            className="cinema-btn-gold inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#fff3cf]"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>Продолжить</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="cinema-btn-obsidian inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#f3d082]"
          >
            <RotateCcw className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
            <span>Начать сначала</span>
          </button>

          <button
            type="button"
            onClick={onReturnTitle}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#e6b85c]/22 bg-transparent px-5 py-2.5 text-sm font-medium text-[#c5d4ec] transition-colors hover:border-[#e6b85c]/50 hover:text-[#fff3cf] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#f3d082]"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Вернуться к порталу</span>
          </button>
        </div>
      </div>
    </div>
  );
};
