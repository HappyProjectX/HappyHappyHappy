import React, { useState } from 'react';
import { Download, Share } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';
import { FiligreeCorners } from './CinematographicFrame';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.blur();
          void install();
        }}
        className="cinema-btn-obsidian flex h-10 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-[#f3d082] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 text-[#e6b85c]" aria-hidden="true" />
        <span>Установить</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            setShowIOSGuide(true);
          }}
          className="cinema-btn-obsidian flex h-10 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-[#f3d082] whitespace-nowrap shrink-0"
        >
          <Share className="h-3.5 w-3.5 text-[#e6b85c]" aria-hidden="true" />
          <span>На экран</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#02050f]/80 p-4"
          >
            <div className="cinema-glass relative w-full max-w-sm rounded-2xl p-6 text-[#e8eef9]">
              <FiligreeCorners tone="gold" size="sm" />
              <h3
                id="ios-install-title"
                className="font-display cinema-gold-title text-lg font-bold"
              >
                Установить на iPhone / iPad
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#c5d4ec]">
                1. Нажмите кнопку <strong className="text-[#fff3cf]">Поделиться</strong> в нижней панели
                Safari.
                <br />
                2. Выберите пункт <strong className="text-[#fff3cf]">«На экран Домой»</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="cinema-btn-gold mt-5 w-full rounded-xl px-4 py-2.5 text-sm font-bold"
              >
                Закрыть
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="cinema-glass-ribbon fixed bottom-4 left-4 z-50 rounded-lg px-3 py-1.5 text-xs font-medium text-[#f3d082]"
    >
      Офлайн-режим · Работает из кэша
    </div>
  );
};
