import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  KeyRound,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { CAFE_HAT_SPEECH } from '../game/chapter2Data';
import { fetchHatVideoStatus, type VoicePersona } from '../services/aiClient';
import { FiligreeCorners, FiligreeDivider } from './CinematographicFrame';

interface CafeMinskViewProps {
  startPassword: string;
  localTestVideoUrl: string | null;
  onReplayVoice: (text: string, persona?: VoicePersona) => void;
  onUnlockSound: () => void;
  onProceedToPortal: () => void;
  onBackHome: () => void;
}

const DEFAULT_HAT_VIDEO_URL =
  '/assets/aistudio/video_2026-11-19_17-00-29_f732173e.mp4';

type CafeStep = 'seal' | 'playing' | 'password';

export const CafeMinskView: React.FC<CafeMinskViewProps> = ({
  startPassword,
  localTestVideoUrl,
  onReplayVoice,
  onUnlockSound,
  onProceedToPortal,
  onBackHome,
}) => {
  const [step, setStep] = useState<CafeStep>('seal');
  const [serverVideoUrl, setServerVideoUrl] = useState<string | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchHatVideoStatus().then((status) => {
      if (!cancelled && status.exists && status.url) {
        setServerVideoUrl(status.url);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeVideoUrl =
    localTestVideoUrl ||
    (!videoFailed ? serverVideoUrl || DEFAULT_HAT_VIDEO_URL : null);

  const handleOpenSeal = () => {
    onUnlockSound();
    setStep('playing');
    if (activeVideoUrl && videoRef.current) {
      videoRef.current.currentTime = 0;
      void videoRef.current.play().catch(() => {
        // Keep the video controls visible if mobile browser blocks unmuted autoplay
      });
    } else {
      onReplayVoice(CAFE_HAT_SPEECH, 'hat');
    }
  };

  const handleReplay = () => {
    setStep('playing');
    if (activeVideoUrl && videoRef.current) {
      videoRef.current.currentTime = 0;
      void videoRef.current.play().catch(() => {});
    } else {
      onReplayVoice(CAFE_HAT_SPEECH, 'hat');
    }
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4 sm:p-6">
      {/* Top header bar */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-[#e6b85c]">
            Отголоски из Минска
          </p>
          <h1 className="font-display cinema-gold-title mt-0.5 text-xl font-bold sm:text-2xl">
            Распределительная шляпа
          </h1>
        </div>
        <button
          type="button"
          onClick={onBackHome}
          className="cinema-btn-obsidian pointer-events-auto min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
        >
          На главную
        </button>
      </div>

      {/* Step 1: Crimson Wax Seal (1 tap unlocks sound on iOS/Android) */}
      {step === 'seal' && (
        <div className="cinema-glass pointer-events-auto relative mx-auto my-auto flex max-w-md flex-col items-center rounded-2xl p-6 text-center sm:p-7">
          <FiligreeCorners tone="gold" size="md" />

          <button
            type="button"
            onClick={handleOpenSeal}
            aria-label="Коснуться алой восковой печати"
            className="group relative flex h-28 w-28 items-center justify-center rounded-full border-4 border-[#e6b85c]/75 bg-gradient-to-br from-rose-700 via-red-800 to-rose-950 shadow-[0_0_48px_rgba(225,29,72,0.48),inset_0_2px_10px_rgba(255,243,207,0.35)] transition-transform duration-200 hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#f3d082]"
          >
            <span className="font-display text-3xl font-bold text-[#fff3cf] drop-shadow">
              H
            </span>
          </button>
          <h2 className="font-display cinema-gold-title mt-5 text-xl font-bold">
            Знак под сургучной печатью
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#e8eef9]">
            Милана и Настя, коснитесь алой восковой печати, чтобы включить звук
            и услышать голос Распределительной шляпы!
          </p>
          <button
            type="button"
            onClick={handleOpenSeal}
            className="cinema-btn-gold mt-5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-bold whitespace-nowrap"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Коснуться печати и включить видео</span>
          </button>
        </div>
      )}

      {/* Embedded Hat Video (kept mounted so synchronous tap playback works on iOS/Android) */}
      <div
        className={
          step === 'playing'
            ? 'cinema-glass pointer-events-auto relative mx-auto mt-auto mb-2 flex w-full max-w-lg flex-col gap-3 rounded-2xl p-4 sm:p-5'
            : 'pointer-events-none fixed -left-[9999px] h-1 w-1 overflow-hidden opacity-0'
        }
        aria-hidden={step !== 'playing'}
      >
        {step === 'playing' && <FiligreeCorners tone="gold" size="sm" />}

        {activeVideoUrl ? (
          <div className="relative overflow-hidden rounded-xl border border-[#e6b85c]/45 bg-black shadow-[0_12px_36px_rgba(0,0,0,0.65)]">
            <video
              ref={videoRef}
              src={activeVideoUrl}
              playsInline
              preload="auto"
              controls
              onEnded={() => setStep('password')}
              onError={() => {
                setVideoFailed(true);
                if (step === 'playing') {
                  onReplayVoice(CAFE_HAT_SPEECH, 'hat');
                }
              }}
              className="aspect-video w-full bg-black object-contain"
            />
            <div className="pointer-events-none absolute inset-0">
              <FiligreeCorners tone="gold" size="sm" />
            </div>
          </div>
        ) : (
          <div className="cinema-inset-surface flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs text-[#f3d082]">
            <span>Говорящая 3D-Шляпа Хогвартса в прямом эфире</span>
            <button
              type="button"
              onClick={() => onReplayVoice(CAFE_HAT_SPEECH, 'hat')}
              className="cinema-btn-obsidian inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold whitespace-nowrap"
            >
              <Volume2 className="h-3.5 w-3.5 text-[#e6b85c]" aria-hidden="true" />
              <span>Голос</span>
            </button>
          </div>
        )}

        <blockquote className="cinema-inset-surface rounded-xl px-4 py-3 text-sm leading-relaxed text-[#fff3cf]">
          «{CAFE_HAT_SPEECH}»
        </blockquote>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              if (activeVideoUrl && videoRef.current) {
                videoRef.current.currentTime = 0;
                void videoRef.current.play().catch(() => {});
              } else {
                onReplayVoice(CAFE_HAT_SPEECH, 'hat');
              }
            }}
            className="cinema-btn-obsidian inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
          >
            <Volume2 className="h-4 w-4 text-[#e6b85c]" aria-hidden="true" />
            <span>Повторить видео</span>
          </button>

          <button
            type="button"
            onClick={() => {
              videoRef.current?.pause();
              setStep('password');
            }}
            className="cinema-btn-gold inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-bold whitespace-nowrap sm:flex-none"
          >
            <span>Получить тайный пароль</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Step 3: Home PC Portal Password Card */}
      {step === 'password' && (
        <div className="cinema-glass pointer-events-auto relative mx-auto my-auto flex w-full max-w-md flex-col items-center rounded-2xl p-6 text-center sm:p-7">
          <FiligreeCorners tone="gold" size="md" />

          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#e6b85c]/50 bg-[#e6b85c]/14 text-[#f3d082] shadow-[0_0_20px_rgba(230,184,92,0.22)]">
            <KeyRound className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="font-display cinema-gold-title mt-3 text-xl font-bold">
            Пароль для домашнего портала
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#c5d4ec] sm:text-sm">
            Запомните или сфотографируйте этот код! Дома откройте{' '}
            <strong className="text-[#fff3cf]">Звёздный портал</strong> на
            большом экране компьютера и введите его:
          </p>

          <FiligreeDivider className="my-4 w-full" />

          <div className="cinema-inset-surface w-full rounded-xl border border-[#e6b85c]/55 px-5 py-4 shadow-[0_0_24px_rgba(230,184,92,0.14)]">
            <div className="cinema-gold-title font-mono text-2xl font-bold tracking-[0.22em] tabular-nums sm:text-3xl">
              {startPassword}
            </div>
          </div>

          <div className="mt-5 flex w-full flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={handleReplay}
              className="cinema-btn-obsidian inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4 text-[#e6b85c]" aria-hidden="true" />
              <span>Повторить послание</span>
            </button>

            <button
              type="button"
              onClick={onProceedToPortal}
              className="cinema-btn-gold inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap"
            >
              <span>К домашнему порталу</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
