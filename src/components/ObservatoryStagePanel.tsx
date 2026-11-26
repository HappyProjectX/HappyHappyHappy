import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  Download,
  Eye,
  EyeOff,
  Film,
  HelpCircle,
  Home,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  GUARDIAN_INITIATION_TEXT,
  HEDWIG_WIRE_PUZZLE_HINTS,
} from '../game/chapter2Data';
import type { QuestState } from '../game/rules';
import { matchSpellText, type VoicePersona } from '../services/aiClient';
import { FiligreeCorners, FiligreeDivider } from './CinematographicFrame';
import { MagicEyeScanner } from './MagicEyeScanner';

const FINALE_VIDEO_URL =
  '/assets/aistudio/video_2026-11-20_12-01-43_df9e62d7.mp4';

interface ObservatoryStagePanelProps {
  questState: QuestState;
  onReplayVoice: (text: string, persona?: VoicePersona) => void;
  onRevealWireHint: () => void;
  onStageVerified: (
    stage: 'metal_puzzle' | 'painted_casket' | 'assembled_puzzle',
  ) => void;
  onProceedNextStage: () => void;
  onAwakenPatronus: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onCameraReadyChange?: (ready: boolean) => void;
  onCameraProcessingChange?: (processing: boolean) => void;
  peekGrabberRef?: React.MutableRefObject<(() => string | null) | null>;
  onSpellAttempt?: (text: string, matched: boolean) => void;
  onFinaleVideoPlayingChange?: (playing: boolean) => void;
  onFinaleDiplomaOpen?: () => void;
  vaultCutsceneActive?: boolean;
}

function downloadGuardianDiploma(patronusAnimal: 'fox' | 'owl') {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 900;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Midnight Obsidian & Sapphire gradient backdrop
  const bg = ctx.createRadialGradient(800, 360, 60, 800, 450, 960);
  bg.addColorStop(0, '#0d1d42');
  bg.addColorStop(0.55, '#071127');
  bg.addColorStop(1, '#040916');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1600, 900);

  // Subtle starfield with warm antique gold and Patronus ice motes
  for (let i = 0; i < 190; i++) {
    const sx = (i * 211 + 43) % 1600;
    const sy = (i * 137 + 29) % 900;
    ctx.fillStyle =
      i % 4 === 0 ? 'rgba(125, 211, 252, 0.72)' : 'rgba(255, 243, 207, 0.58)';
    ctx.beginPath();
    ctx.arc(sx, sy, i % 9 === 0 ? 2.5 : 1.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Double antique gold outer and inner filigree borders
  ctx.strokeStyle = 'rgba(230, 184, 92, 0.82)';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, 1528, 828);
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(54, 54, 1492, 792);

  // Corner gold filigree accents
  const drawCorner = (x: number, y: number, sx: number, sy: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.strokeStyle = '#fff3cf';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 56);
    ctx.lineTo(0, 12);
    ctx.quadraticCurveTo(0, 0, 12, 0);
    ctx.lineTo(56, 0);
    ctx.stroke();
    ctx.fillStyle = '#e6b85c';
    ctx.beginPath();
    ctx.moveTo(16, 8);
    ctx.lineTo(22, 16);
    ctx.lineTo(16, 24);
    ctx.lineTo(10, 16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawCorner(66, 66, 1, 1);
  drawCorner(1534, 66, -1, 1);
  drawCorner(66, 834, 1, -1);
  drawCorner(1534, 834, -1, -1);

  ctx.fillStyle = '#cbefff';
  ctx.font = 'bold 26px Montserrat, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ОРДЕН ХРАНИТЕЛЕЙ · ЗВЁЗДНАЯ ОБСЕРВАТОРИЯ', 800, 138);

  const goldTextGrad = ctx.createLinearGradient(0, 175, 0, 255);
  goldTextGrad.addColorStop(0, '#fff7df');
  goldTextGrad.addColorStop(0.55, '#f3d082');
  goldTextGrad.addColorStop(1, '#c9963b');
  ctx.fillStyle = goldTextGrad;
  ctx.font = 'bold 62px "Playfair Display", Georgia, serif';
  ctx.fillText('ИМЕННОЙ ДИПЛОМ ХРАНИТЕЛЬНИЦ', 800, 226);

  ctx.fillStyle = '#fff3cf';
  ctx.font = 'bold 54px "Playfair Display", Georgia, serif';
  ctx.fillText('Милана   &   Настя', 800, 326);

  // Ornamental divider with central diamond star
  ctx.strokeStyle = 'rgba(230, 184, 92, 0.52)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(280, 376);
  ctx.lineTo(776, 376);
  ctx.moveTo(824, 376);
  ctx.lineTo(1320, 376);
  ctx.stroke();
  ctx.fillStyle = '#f3d082';
  ctx.beginPath();
  ctx.moveTo(800, 364);
  ctx.lineTo(812, 376);
  ctx.lineTo(800, 388);
  ctx.lineTo(788, 376);
  ctx.closePath();
  ctx.fill();

  const patronusLabel =
    patronusAnimal === 'owl'
      ? 'Серебристая Сова-Защитница'
      : 'Серебристая Лиса-Хранительница';

  ctx.fillStyle = '#e8eef9';
  ctx.font = '30px Montserrat, sans-serif';
  ctx.fillText(
    'Сёстры самостоятельно распутали стальные чары, оживили красками шкатулку,',
    800,
    452,
  );
  ctx.fillText(
    'собрали волшебный пазл и пробудили своего Патронуса под северным сиянием:',
    800,
    500,
  );

  ctx.fillStyle = '#7dd3fc';
  ctx.font = 'bold 42px "Playfair Display", Georgia, serif';
  ctx.fillText(patronusLabel, 800, 592);

  ctx.fillStyle = '#f3d082';
  ctx.font = 'bold 26px Montserrat, sans-serif';
  ctx.fillText('ЭКСПЕКТО ПАТРОНУМ! · ШАЛОСТЬ УДАЛАСЬ!', 800, 746);

  const link = document.createElement('a');
  link.download = 'Диплом-Хранительниц-Милана-и-Настя.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export const ObservatoryStagePanel: React.FC<ObservatoryStagePanelProps> = ({
  questState,
  onReplayVoice,
  onRevealWireHint,
  onStageVerified,
  onProceedNextStage,
  onAwakenPatronus,
  onRestart,
  onReturnTitle,
  onCameraReadyChange,
  onCameraProcessingChange,
  peekGrabberRef,
  onSpellAttempt,
  onFinaleVideoPlayingChange,
  onFinaleDiplomaOpen,
  vaultCutsceneActive = false,
}) => {
  const [minimized, setMinimized] = useState(false);
  const [victoryView, setVictoryView] = useState<'video' | 'diploma'>('video');
  const [videoNeedsTap, setVideoNeedsTap] = useState(false);
  const [spellInput, setSpellInput] = useState('');
  const [spellError, setSpellError] = useState<string | null>(null);
  const finaleVideoRef = useRef<HTMLVideoElement | null>(null);
  const diplomaAnnouncedRef = useRef(false);
  const prevCutsceneRef = useRef(false);
  const onFinaleVideoPlayingChangeRef = useRef(onFinaleVideoPlayingChange);
  onFinaleVideoPlayingChangeRef.current = onFinaleVideoPlayingChange;

  useEffect(() => {
    setMinimized(false);
    setVictoryView('video');
    setVideoNeedsTap(false);
    diplomaAnnouncedRef.current = false;
    setSpellInput('');
    setSpellError(null);
    return () => {
      onFinaleVideoPlayingChangeRef.current?.(false);
    };
  }, [questState.phase]);

  useEffect(() => {
    if (prevCutsceneRef.current && !vaultCutsceneActive) {
      setMinimized(false);
    }
    prevCutsceneRef.current = vaultCutsceneActive;
  }, [vaultCutsceneActive]);

  // Attempt automatic unmuted playback when the finale video view mounts in victory
  useEffect(() => {
    if (
      questState.phase !== 'victory' ||
      victoryView !== 'video' ||
      minimized ||
      questState.paused
    ) {
      return;
    }
    const video = finaleVideoRef.current;
    if (!video) return;
    video.currentTime = 0;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        setVideoNeedsTap(true);
      });
    }
  }, [questState.phase, victoryView, minimized, questState.paused]);

  if (questState.paused) return null;

  const patronusLabel =
    questState.config.patronusAnimal === 'owl'
      ? 'Полярная Сова'
      : 'Серебристая Лиса';

  const openDiplomaStep = () => {
    finaleVideoRef.current?.pause();
    onFinaleVideoPlayingChange?.(false);
    setVictoryView('diploma');
    if (!diplomaAnnouncedRef.current) {
      diplomaAnnouncedRef.current = true;
      onFinaleDiplomaOpen?.();
    }
  };

  const handleSpellSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (matchSpellText(spellInput, ['patronus']) === 'patronus') {
      setSpellError(null);
      onSpellAttempt?.(spellInput, true);
      onAwakenPatronus();
    } else {
      onSpellAttempt?.(spellInput, false);
      setSpellError(
        'Напишите заклинание «Экспекто Патронум» или нажмите кнопку пробуждения!',
      );
    }
  };

  if (questState.phase === 'victory') {
    if (minimized) {
      return (
        <div className="pointer-events-none absolute bottom-4 left-0 right-0 z-20 flex justify-center gap-2 px-4">
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="cinema-glass-patronus pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold text-[#cbefff] transition-transform hover:-translate-y-0.5 whitespace-nowrap"
          >
            <Eye className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
            <span>
              {victoryView === 'video'
                ? 'Вернуть финальное видео'
                : 'Показать диплом и Тайник №4'}
            </span>
          </button>
        </div>
      );
    }

    if (victoryView === 'video') {
      return (
        <section
          aria-live="polite"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-3 pt-16 sm:p-5 sm:pt-20"
        >
          <div className="cinema-glass-patronus pointer-events-auto relative flex max-h-[82vh] w-full max-w-lg flex-col items-center rounded-2xl p-4 sm:p-5">
            <FiligreeCorners tone="patronus" size="lg" />

            <div className="flex w-full flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.14em] text-[#7dd3fc]">
                  Патронус пробудился · {patronusLabel}
                </p>
                <h2 className="font-display cinema-gold-title mt-0.5 text-lg font-bold sm:text-xl">
                  Финальное послание для Миланы и Насти
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  finaleVideoRef.current?.pause();
                  onFinaleVideoPlayingChange?.(false);
                  setMinimized(true);
                }}
                className="cinema-btn-obsidian inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#c5d4ec] whitespace-nowrap"
              >
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Любоваться</span>
              </button>
            </div>

            <div className="relative mt-3 aspect-[9/16] h-[48vh] max-h-[490px] min-h-[260px] overflow-hidden rounded-xl border border-[#7dd3fc]/45 bg-black shadow-[0_0_38px_rgba(56,189,248,0.22)]">
              <video
                ref={finaleVideoRef}
                src={FINALE_VIDEO_URL}
                playsInline
                controls
                preload="auto"
                onPlay={() => {
                  setVideoNeedsTap(false);
                  onFinaleVideoPlayingChange?.(true);
                }}
                onPause={() => onFinaleVideoPlayingChange?.(false)}
                onEnded={openDiplomaStep}
                className="h-full w-full bg-black object-contain"
              />
              <div className="pointer-events-none absolute inset-0">
                <FiligreeCorners tone="patronus" size="sm" />
              </div>

              {videoNeedsTap && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                  <button
                    type="button"
                    onClick={() => {
                      setVideoNeedsTap(false);
                      void finaleVideoRef.current?.play().catch(() => {});
                    }}
                    className="cinema-btn-gold inline-flex min-h-[48px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold shadow-[0_0_28px_rgba(230,184,92,0.45)]"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    <span>Включить финальное видео</span>
                  </button>
                </div>
              )}
            </div>

            <div className="mt-3.5 flex w-full flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={openDiplomaStep}
                className="cinema-btn-patronus inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2 text-xs font-bold sm:text-sm whitespace-nowrap"
              >
                <Award className="h-4 w-4" aria-hidden="true" />
                <span>Открыть Диплом и Тайник №4</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      );
    }

    return (
      <section
        aria-live="polite"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center p-3 sm:p-5"
      >
        <div className="cinema-glass-patronus cinema-scroll pointer-events-auto relative max-h-[68vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-5 sm:p-6">
          <FiligreeCorners tone="patronus" size="lg" />

          <div className="flex flex-wrap items-start justify-between gap-2.5">
            <div>
              <p className="text-xs font-semibold tracking-[0.14em] text-[#7dd3fc]">
                Посвящение под северным сиянием · {patronusLabel}
              </p>
              <h2 className="font-display cinema-gold-title mt-1 text-xl font-bold sm:text-2xl">
                Орден Хранителей: Милана и Настя!
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVictoryView('video')}
                className="cinema-btn-obsidian inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
              >
                <Film className="h-3.5 w-3.5 text-[#f3d082]" aria-hidden="true" />
                <span>Видео</span>
              </button>
              <button
                type="button"
                onClick={() => onReplayVoice(GUARDIAN_INITIATION_TEXT, 'hat')}
                className="cinema-btn-obsidian inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
                <span>Посвящение</span>
              </button>
              <button
                type="button"
                onClick={() => setMinimized(true)}
                className="cinema-btn-obsidian inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#c5d4ec] whitespace-nowrap"
              >
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Любоваться</span>
              </button>
            </div>
          </div>

          <FiligreeDivider tone="patronus" className="my-3.5" />

          <p className="text-xs leading-relaxed text-[#e8eef9] sm:text-sm">
            {GUARDIAN_INITIATION_TEXT}
          </p>

          {/* Cache #4 Final Gift Clues — Collector Gold Inset */}
          <div
            className="mt-4 rounded-xl border border-[#e6b85c]/40 p-4"
            style={{
              background:
                'linear-gradient(155deg, rgba(23, 24, 38, 0.72) 0%, rgba(7, 16, 36, 0.9) 100%)',
              boxShadow: 'inset 0 1px 0 rgba(255, 243, 207, 0.22)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-[#f3d082] sm:text-sm">
                <Award className="h-4 w-4 text-[#e6b85c]" aria-hidden="true" />
                <span>Шалость удалась! · Главный подарок</span>
              </div>
              <button
                type="button"
                onClick={() => onReplayVoice(questState.config.cache4Text, 'owl')}
                className="cinema-btn-obsidian inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap"
              >
                <Volume2 className="h-3 w-3 text-[#e6b85c]" aria-hidden="true" />
                <span>Букля</span>
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#fff3cf] sm:text-sm">
              {questState.config.cache4Text}
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                downloadGuardianDiploma(questState.config.patronusAnimal)
              }
              className="cinema-btn-gold inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold sm:flex-none sm:text-sm whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#fff3cf]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Скачать диплом Хранительниц (PNG)</span>
            </button>

            <button
              type="button"
              onClick={onRestart}
              className="cinema-btn-obsidian inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
              <span>Пройти заново</span>
            </button>

            <button
              type="button"
              onClick={onReturnTitle}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#e6b85c]/22 bg-[#060e22]/85 px-4 py-2 text-xs font-medium text-[#c5d4ec] transition-colors hover:border-[#e6b85c]/50 hover:text-[#fff3cf] whitespace-nowrap shrink-0"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span>К порталу</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const stageNumberLabel =
    questState.phase === 'cache1'
      ? 'Этап 1 из 3'
      : questState.phase === 'cache2'
        ? 'Этап 2 из 3'
        : 'Этап 3 из 3';

  if (vaultCutsceneActive && questState.phase === 'cache3') {
    return (
      <div
        aria-live="polite"
        className="pointer-events-none absolute bottom-4 left-0 right-0 z-20 flex justify-center px-4"
      >
        <p className="cinema-glass rounded-xl px-5 py-2.5 text-center text-xs font-semibold tracking-wide text-[#fff3cf] sm:text-sm">
          Свин-страж схватил крылатый ключ и отпирает Гоблинский сейф…
        </p>
      </div>
    );
  }

  if (minimized) {
    return (
      <div className="pointer-events-none absolute bottom-4 left-0 right-0 z-20 flex flex-col items-center gap-2 px-4">
        <p className="rounded-lg border border-[#e6b85c]/25 bg-[#060e22]/85 px-3 py-1 text-[11px] text-[#cbefff]">
          Нажмите на Шляпу, Говорящий портрет или Котёл зелий в Выручай-комнате!
        </p>
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="cinema-glass pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold text-[#fff3cf] transition-transform hover:-translate-y-0.5 whitespace-nowrap"
        >
          <Eye className="h-4 w-4 text-[#f3d082]" aria-hidden="true" />
          <span>Вернуть задание ({stageNumberLabel})</span>
        </button>
      </div>
    );
  }

  return (
    <section
      aria-live="polite"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center p-3 sm:p-5"
    >
      <div className="cinema-glass cinema-scroll pointer-events-auto relative max-h-[72vh] w-full max-w-3xl overflow-y-auto rounded-2xl p-4 sm:p-6">
        <FiligreeCorners tone="gold" size="md" />

        {/* STAGE 1: Cache #1 — Wire Puzzles + Hedwig 2-Level Hints + Magic Eye */}
        {questState.phase === 'cache1' && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-[#e6b85c]">
                  Тайник №1 · Стальные чары
                </p>
                <h2 className="font-display cinema-gold-title mt-0.5 text-lg font-bold sm:text-xl">
                  Найдите свёрток и расцепите головоломки
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  className="cinema-btn-obsidian inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#c5d4ec] whitespace-nowrap"
                >
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Осмотреться</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onReplayVoice(questState.config.cache1Text, 'owl')
                  }
                  className="cinema-btn-obsidian inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
                  <span>Букля</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onRevealWireHint();
                    const nextText =
                      questState.wireHintLevel === 0
                        ? HEDWIG_WIRE_PUZZLE_HINTS.level1
                        : HEDWIG_WIRE_PUZZLE_HINTS.level2;
                    onReplayVoice(nextText, 'owl');
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#e6b85c]/45 bg-[#e6b85c]/14 px-3 py-1.5 text-xs font-semibold text-[#fff3cf] transition-colors hover:border-[#f3d082]/75 hover:bg-[#e6b85c]/22 whitespace-nowrap"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-[#e6b85c]" aria-hidden="true" />
                  <span>
                    Подсказка Букли (
                    {questState.wireHintLevel === 0
                      ? 'уровень 1'
                      : questState.wireHintLevel === 1
                        ? 'уровень 2'
                        : 'максимум'}
                    )
                  </span>
                </button>
              </div>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-[#e8eef9] sm:text-[15px] sm:leading-relaxed">
              {questState.config.cache1Text}
            </p>

            {questState.wireHintLevel >= 1 && (
              <div className="cinema-inset-surface mt-2.5 space-y-2 rounded-xl p-3 text-xs leading-relaxed text-[#fff3cf]">
                <p>{HEDWIG_WIRE_PUZZLE_HINTS.level1}</p>
                {questState.wireHintLevel >= 2 && (
                  <p className="border-t border-[#e6b85c]/20 pt-2 text-[#cbefff]">
                    {HEDWIG_WIRE_PUZZLE_HINTS.level2}
                  </p>
                )}
              </div>
            )}

            <MagicEyeScanner
              stage="metal_puzzle"
              patronusAnimal={questState.config.patronusAnimal}
              frameGuide="Разложите расцеплённые детали в 3–5 см друг от друга на столе или белом листе"
              verified={questState.cache1Verified}
              onVerified={() => onStageVerified('metal_puzzle')}
              onReplayVoice={onReplayVoice}
              onCameraReadyChange={onCameraReadyChange}
              onProcessingChange={onCameraProcessingChange}
              peekGrabberRef={peekGrabberRef}
            />

            {questState.cache1Verified && (
              <button
                type="button"
                onClick={onProceedNextStage}
                className="cinema-btn-gold mt-3.5 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold whitespace-nowrap"
              >
                <span>Открыть Тайник №2</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </>
        )}

        {/* STAGE 2: Cache #2 — Chameleon Paint Casket */}
        {questState.phase === 'cache2' && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-[#e6b85c]">
                  Тайник №2 · Магия красок-хамелеонов
                </p>
                <h2 className="font-display cinema-gold-title mt-0.5 text-lg font-bold sm:text-xl">
                  Раскрасьте шкатулку, прежде чем открыть крышку!
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  className="cinema-btn-obsidian inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#c5d4ec] whitespace-nowrap"
                >
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Осмотреться</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onReplayVoice(questState.config.cache2Text, 'owl')
                  }
                  className="cinema-btn-obsidian inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
                  <span>Букля</span>
                </button>
              </div>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-[#e8eef9] sm:text-[15px] sm:leading-relaxed">
              {questState.config.cache2Text}
            </p>

            <MagicEyeScanner
              stage="painted_casket"
              patronusAnimal={questState.config.patronusAnimal}
              frameGuide="Покажите шкатулку, раскрашенную красками-хамелеонами"
              verified={questState.cache2Verified}
              onVerified={() => onStageVerified('painted_casket')}
              onReplayVoice={onReplayVoice}
              onCameraReadyChange={onCameraReadyChange}
              onProcessingChange={onCameraProcessingChange}
              peekGrabberRef={peekGrabberRef}
            />

            {questState.cache2Verified && (
              <button
                type="button"
                onClick={onProceedNextStage}
                className="cinema-btn-gold mt-3.5 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold whitespace-nowrap"
              >
                <span>Снять чары с крышки → К Тайнику №3</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </>
        )}

        {/* STAGE 3: Cache #3 — Assembled Wooden Puzzle + Text-only Incantation */}
        {questState.phase === 'cache3' && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-[#7dd3fc]">
                  Тайник №3 · Образ Патронуса ({patronusLabel})
                </p>
                <h2 className="font-display cinema-gold-title mt-0.5 text-lg font-bold sm:text-xl">
                  Вставьте детали из шкатулки и соберите пазл
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  className="cinema-btn-obsidian inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#c5d4ec] whitespace-nowrap"
                >
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Осмотреться</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onReplayVoice(questState.config.cache3Text, 'owl')
                  }
                  className="cinema-btn-obsidian inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
                  <span>Букля</span>
                </button>
              </div>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-[#e8eef9] sm:text-[15px] sm:leading-relaxed">
              {questState.config.cache3Text}
            </p>

            <MagicEyeScanner
              stage="assembled_puzzle"
              patronusAnimal={questState.config.patronusAnimal}
              frameGuide={`Покажите собранный деревянный пазл (${patronusLabel}) целиком`}
              verified={questState.puzzleVerified}
              onVerified={() => onStageVerified('assembled_puzzle')}
              onReplayVoice={onReplayVoice}
              onCameraReadyChange={onCameraReadyChange}
              onProcessingChange={onCameraProcessingChange}
              peekGrabberRef={peekGrabberRef}
            />

            {questState.puzzleVerified && (
              <div
                className="mt-3.5 rounded-xl border border-[#7dd3fc]/40 p-3.5"
                style={{
                  background:
                    'linear-gradient(160deg, rgba(10, 24, 52, 0.88) 0%, rgba(5, 13, 30, 0.92) 100%)',
                  boxShadow: 'inset 0 1px 0 rgba(203, 239, 255, 0.22)',
                }}
              >
                <p className="text-xs font-semibold text-[#cbefff] sm:text-sm">
                  Пазл готов! Напишите финальное заклинание{' '}
                  <strong className="text-[#fff3cf]">«Экспекто Патронум!»</strong>{' '}
                  или нажмите кнопку, чтобы призвать Хранителя:
                </p>

                <form
                  onSubmit={handleSpellSubmit}
                  className="mt-2.5 flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    type="text"
                    value={spellInput}
                    onChange={(e) => {
                      const v = e.target.value;
                      setSpellInput(v);
                      if (spellError) setSpellError(null);
                      if (matchSpellText(v, ['patronus']) === 'patronus') {
                        onAwakenPatronus();
                      }
                    }}
                    placeholder="Например: Экспекто Патронум"
                    aria-label="Заклинание Экспекто Патронум"
                    className="cinema-input min-h-[44px] flex-1 rounded-xl px-3.5 py-2 text-sm placeholder:text-[#6e82a3]"
                  />
                  <button
                    type="button"
                    onClick={onAwakenPatronus}
                    className="cinema-btn-patronus inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-bold whitespace-nowrap"
                  >
                    <Wand2 className="h-4 w-4" aria-hidden="true" />
                    <span>Пробудить Патронуса!</span>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </button>
                </form>

                {spellError && (
                  <p className="mt-1.5 text-xs text-rose-300" role="alert">
                    {spellError}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
