import React, { useState } from 'react';
import {
  ArrowRight,
  KeyRound,
  Lock,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { PARENT_BYPASS_CODE, type Chapter2Config } from '../game/chapter2Data';
import type { PlayableStageNumber } from '../game/rules';
import { FiligreeCorners, FiligreeDivider } from './CinematographicFrame';
import { PWAInstallButton } from './PWAInstallButton';

interface PortalScreenProps {
  config: Chapter2Config;
  isHatSpeaking: boolean;
  onSpeakHat: () => void;
  onUnlockPortal: (
    password: string,
    startStage?: PlayableStageNumber,
  ) => boolean;
  onOpenWorkshop: () => void;
}

const PORTAL_STAGES: ReadonlyArray<{
  stage: PlayableStageNumber;
  num: string;
  title: string;
  subtitle: string;
  accentClass: string;
}> = [
  {
    stage: 1,
    num: '01.',
    title: 'Стальные чары',
    subtitle: 'Найдите головоломку и покажите Магическому Оку',
    accentClass: 'text-[#e6b85c]',
  },
  {
    stage: 2,
    num: '02.',
    title: 'Шкатулка-хамелеон',
    subtitle: 'Раскрасьте шкатулку и соберите детали пазла',
    accentClass: 'text-[#7dd3fc]',
  },
  {
    stage: 3,
    num: '03.',
    title: 'Пазл и Патронус',
    subtitle: 'Пробудите дух хранителя и откройте 4-й тайник',
    accentClass: 'text-emerald-300',
  },
];

export const PortalScreen: React.FC<PortalScreenProps> = ({
  config,
  isHatSpeaking,
  onSpeakHat,
  onUnlockPortal,
  onOpenWorkshop,
}) => {
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [selectedStage, setSelectedStage] = useState<PlayableStageNumber>(1);
  const [pinPromptOpen, setPinPromptOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  const handlePortalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onUnlockPortal(passwordInput, selectedStage);
    if (!ok) {
      setPasswordError(
        `Слово не подошло. Введите простое волшебное слово «${config.startPassword}» или нажмите кнопку быстрого старта ниже.`,
      );
    } else {
      setPasswordError(null);
    }
  };

  const handlePinChange = (val: string) => {
    setPinInput(val);
    setPinError(false);
    if (val.trim() === PARENT_BYPASS_CODE) {
      setPinPromptOpen(false);
      setPinInput('');
      setPinError(false);
      onOpenWorkshop();
    } else if (val.trim().length >= 3) {
      setPinError(true);
    }
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Unboxed Cinema Header + Discreet Parent Lock */}
      <div className="flex items-start justify-between gap-3">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-[0.18em] text-[#e6b85c]">
            Библиотека Звёздной обсерватории
          </p>
          <h1 className="font-display cinema-gold-title mt-1 text-2xl font-bold leading-tight sm:text-4xl">
            Хроники Полуночной башни
          </h1>
          <p className="mt-1.5 text-xs text-[#c5d4ec] sm:text-sm">
            Милана и Настя, нажмите на Шляпу в центре, Говорящий портрет или Котёл зелий справа!
          </p>
        </div>

        <div className="pointer-events-auto relative flex items-center gap-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => {
              setPinPromptOpen((v) => !v);
              setPinInput('');
              setPinError(false);
            }}
            aria-label="Вход для родителей"
            title="Настройка для родителей (PIN)"
            className="cinema-btn-obsidian inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#9eb1cf] hover:text-[#fff3cf] focus-visible:outline-2 focus-visible:outline-[#f3d082]"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
          </button>

          {pinPromptOpen && (
            <div className="cinema-glass absolute right-0 top-12 z-40 w-56 rounded-xl p-3.5">
              <label
                htmlFor="parent-pin-input"
                className="block text-[11px] font-semibold text-[#f3d082]"
              >
                Мастерская родителей (PIN)
              </label>
              <input
                id="parent-pin-input"
                type="password"
                inputMode="numeric"
                autoFocus
                maxLength={6}
                value={pinInput}
                onChange={(e) => handlePinChange(e.target.value)}
                placeholder="3 цифры"
                className="cinema-input mt-2 w-full rounded-lg px-2.5 py-1.5 text-center font-mono text-sm tracking-widest tabular-nums"
              />
              {pinError && (
                <p className="mt-1.5 text-[11px] text-rose-300">
                  Неверный PIN-код
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Portal Entry Dock (compact so Sorting Hat + velvet table sit cleanly above) */}
      <div className="pointer-events-auto mx-auto w-full max-w-2xl pb-0.5 sm:pb-1">
        <form
          onSubmit={handlePortalSubmit}
          className="cinema-glass relative rounded-2xl p-3.5 sm:p-4"
        >
          <FiligreeCorners tone="gold" size="md" />

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#e6b85c]/45 bg-[#e6b85c]/12 text-[#f3d082] shadow-[inset_0_1px_0_rgba(255,243,207,0.3)]">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display cinema-gold-title text-base font-bold sm:text-lg">
                  Путь к Патронусу · 3 этапа
                </h2>
                <p className="text-[11px] leading-snug text-[#c5d4ec] sm:text-xs">
                  Волшебное слово для входа:{' '}
                  <span className="font-mono font-bold tracking-wider text-[#fff3cf]">
                    {config.startPassword}
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSpeakHat}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#f3d082] ${
                isHatSpeaking
                  ? 'border-[#f3d082]/75 bg-[#e6b85c]/22 text-[#fff3cf] shadow-[0_0_20px_rgba(230,184,92,0.28)]'
                  : 'cinema-btn-obsidian'
              }`}
            >
              <Volume2 className="h-3.5 w-3.5 text-[#e6b85c]" aria-hidden="true" />
              <span>
                {isHatSpeaking ? 'Шляпа говорит…' : 'Послушать Шляпу'}
              </span>
            </button>
          </div>

          <FiligreeDivider className="my-2.5" />

          {/* Interactive 3-Stage Starting Point Selector */}
          <ol className="grid grid-cols-1 gap-1.5 sm:grid-cols-3 sm:gap-2">
            {PORTAL_STAGES.map((item) => {
              const isSelected = selectedStage === item.stage;
              const isPreCompleted = selectedStage > item.stage;
              return (
                <li key={item.stage}>
                  <button
                    type="button"
                    onClick={() => setSelectedStage(item.stage)}
                    aria-pressed={isSelected}
                    className={`flex h-full w-full items-start gap-2 rounded-xl border p-2 text-left text-xs leading-snug transition-colors ${
                      isSelected
                        ? 'border-[#f3d082]/70 bg-[#e6b85c]/14 shadow-[inset_0_1px_0_rgba(255,243,207,0.25)]'
                        : 'border-[#e6b85c]/16 bg-[#060f24]/60 hover:border-[#e6b85c]/42'
                    }`}
                  >
                    <span
                      className={`font-mono font-bold tabular-nums ${item.accentClass}`}
                    >
                      {item.num}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="font-semibold text-[#e8eef9]">
                          {item.title}
                        </p>
                        {isSelected && (
                          <span className="font-mono text-[10px] font-bold text-[#f3d082]">
                            Старт
                          </span>
                        )}
                        {!isSelected && isPreCompleted && (
                          <span className="font-mono text-[10px] font-semibold text-emerald-300">
                            Пройден
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[10.5px] leading-tight text-[#9eb1cf]">
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={passwordInput}
              onChange={(e) => {
                setPasswordInput(e.target.value);
                if (passwordError) setPasswordError(null);
              }}
              placeholder={`Напишите «${config.startPassword}»`}
              aria-label="Волшебное слово для входа"
              className="cinema-input min-h-[42px] flex-1 rounded-xl px-3.5 py-1.5 font-mono text-sm font-bold tracking-wider uppercase placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-[#6e82a3]"
            />
            <button
              type="submit"
              className="cinema-btn-gold inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-bold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#fff3cf]"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>
                {selectedStage === 1
                  ? 'Открыть путь'
                  : `Открыть ${selectedStage} этап`}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => onUnlockPortal(config.startPassword, 1)}
              className="inline-flex items-center gap-1.5 font-medium text-[#cbefff] underline decoration-[#7dd3fc]/40 underline-offset-4 transition-colors hover:text-[#fff3cf] hover:decoration-[#e6b85c]/70"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
              <span>Начать с 1 этапа («{config.startPassword}»)</span>
            </button>

            <button
              type="button"
              onClick={() => onUnlockPortal(config.startPassword, 3)}
              className="cinema-btn-patronus inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-bold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#cbefff]"
            >
              <span>Войти сразу с 3 уровня</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {passwordError && (
            <p className="mt-2 text-xs text-rose-300" role="alert">
              {passwordError}
            </p>
          )}
        </form>
      </div>
    </div>
  );
};
