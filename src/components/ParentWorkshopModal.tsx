import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Film,
  Loader2,
  QrCode,
  RotateCcw,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  DEFAULT_CHAPTER2_CONFIG,
  type Chapter2Config,
  type PatronusAnimal,
} from '../game/chapter2Data';
import {
  deleteHatVideo,
  fetchHatVideoStatus,
  fetchObservatoryRiddle,
  uploadHatVideo,
  type HatVideoStatus,
} from '../services/aiClient';
import { FiligreeCorners } from './CinematographicFrame';

interface ParentWorkshopModalProps {
  open: boolean;
  onClose: () => void;
  config: Chapter2Config;
  onSaveConfig: (config: Chapter2Config) => void;
  localTestVideoUrl: string | null;
  onSetLocalTestVideoUrl: (url: string | null) => void;
  onPreviewCafeScene: () => void;
  onOpenLiveMonitor: () => void;
}

type WorkshopTab = 'caches' | 'cafe_qr' | 'live_monitor';

export const ParentWorkshopModal: React.FC<ParentWorkshopModalProps> = ({
  open,
  onClose,
  config,
  onSaveConfig,
  localTestVideoUrl,
  onSetLocalTestVideoUrl,
  onPreviewCafeScene,
  onOpenLiveMonitor,
}) => {
  const [tab, setTab] = useState<WorkshopTab>('caches');
  const [draft, setDraft] = useState<Chapter2Config>(config);
  const [loadingRiddle, setLoadingRiddle] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [monitorQrDataUrl, setMonitorQrDataUrl] = useState<string>('');
  const [copiedMonitorLink, setCopiedMonitorLink] = useState(false);
  const [videoStatus, setVideoStatus] = useState<HatVideoStatus | null>(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(config);
    setErrorMsg(null);
    setSavedNotice(false);
    void fetchHatVideoStatus().then(setVideoStatus);
  }, [open, config]);

  const cafeUrl = (() => {
    if (typeof window === 'undefined') return '/?after=minsk';
    const url = new URL(window.location.origin);
    url.searchParams.set('after', 'minsk');
    url.searchParams.set('p', draft.patronusAnimal);
    if (
      draft.startPassword.trim() &&
      draft.startPassword.trim() !== DEFAULT_CHAPTER2_CONFIG.startPassword
    ) {
      url.searchParams.set('code', draft.startPassword.trim());
    }
    return url.toString();
  })();

  const monitorUrl = (() => {
    if (typeof window === 'undefined') return '/?parent=1';
    const url = new URL(window.location.origin);
    url.searchParams.set('parent', '1');
    return url.toString();
  })();

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void QRCode.toDataURL(cafeUrl, {
      width: 420,
      margin: 2,
      color: { dark: '#0b1026', light: '#fef8eb' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    void QRCode.toDataURL(monitorUrl, {
      width: 420,
      margin: 2,
      color: { dark: '#0b1026', light: '#e0f2fe' },
    })
      .then((url) => {
        if (!cancelled) setMonitorQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, cafeUrl, monitorUrl]);

  if (!open) return null;

  const handleGenerateRiddle = async (cacheNumber: 1 | 2 | 3 | 4) => {
    const key = `cache${cacheNumber}Text` as keyof Pick<
      Chapter2Config,
      'cache1Text' | 'cache2Text' | 'cache3Text' | 'cache4Text'
    >;
    const note = draft[key].trim();
    if (!note) {
      setErrorMsg('Сначала напишите пару слов о месте тайника.');
      return;
    }
    setErrorMsg(null);
    setLoadingRiddle(key);
    try {
      const { riddleText } = await fetchObservatoryRiddle({
        cacheNumber,
        locationNote: note,
        patronusAnimal: draft.patronusAnimal,
      });
      setDraft((prev) => ({ ...prev, [key]: riddleText }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Не удалось сочинить загадку.',
      );
    } finally {
      setLoadingRiddle(null);
    }
  };

  const handleSaveAll = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig(draft);
    setSavedNotice(true);
    window.setTimeout(() => {
      setSavedNotice(false);
      onClose();
    }, 450);
  };

  const handleDownloadQrPng = async () => {
    const qrImgSrc =
      qrDataUrl ||
      (await QRCode.toDataURL(cafeUrl, {
        width: 520,
        margin: 2,
        color: { dark: '#0b1026', light: '#fef8eb' },
      }));

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 1160;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#fef8eb';
      ctx.fillRect(0, 0, 900, 1160);

      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 10;
      ctx.strokeRect(28, 28, 844, 1104);
      ctx.strokeStyle = 'rgba(180, 83, 9, 0.45)';
      ctx.lineWidth = 3;
      ctx.strokeRect(46, 46, 808, 1068);

      ctx.fillStyle = '#7f1d1d';
      ctx.font = 'bold 28px Montserrat, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ХОГВАРТС · СЕКРЕТНОЕ ПОСЛАНИЕ ПОСЛЕ МИНСКА', 450, 118);

      ctx.fillStyle = '#0b1026';
      ctx.font = 'bold 48px "Playfair Display", Georgia, serif';
      ctx.fillText('Для Миланы и Насти', 450, 184);

      ctx.fillStyle = '#475569';
      ctx.font = '24px Montserrat, sans-serif';
      ctx.fillText(
        'Наведите камеру телефона и коснитесь алой печати',
        450,
        236,
      );

      ctx.drawImage(img, 190, 280, 520, 520);

      ctx.fillStyle = '#7f1d1d';
      ctx.font = 'bold 30px Montserrat, sans-serif';
      ctx.fillText('Распределительная шляпа ждёт вашего ответа!', 450, 875);

      ctx.fillStyle = '#64748b';
      ctx.font = '20px monospace';
      ctx.fillText('?after=minsk', 450, 1055);

      const link = document.createElement('a');
      link.download = 'QR-кафе-после-Минска-Милана-Настя.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    img.src = qrImgSrc;
  };

  const handleServerVideoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingVideo(true);
    setErrorMsg(null);
    try {
      const res = await uploadHatVideo(file);
      setVideoStatus({
        exists: true,
        url: res.url,
        sizeBytes: res.sizeBytes,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Ошибка загрузки MP4 на сервер.',
      );
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleLocalTestVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (localTestVideoUrl) {
      URL.revokeObjectURL(localTestVideoUrl);
    }
    onSetLocalTestVideoUrl(URL.createObjectURL(file));
  };

  const handleDeleteServerVideo = async () => {
    setErrorMsg(null);
    try {
      await deleteHatVideo();
      setVideoStatus({ exists: false, url: '/media/hat-minsk.mp4' });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Не удалось удалить видео.',
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="workshop-title"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#02050f]/82 p-3 sm:p-5"
    >
      <form
        onSubmit={handleSaveAll}
        className="cinema-glass relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl"
      >
        <FiligreeCorners tone="gold" size="sm" />

        <div className="flex items-start justify-between gap-3 border-b border-[#e6b85c]/20 px-5 py-4">
          <div>
            <h2
              id="workshop-title"
              className="font-display cinema-gold-title text-lg font-bold sm:text-xl"
            >
              Мастерская родителей
            </h2>
            <p className="mt-0.5 text-xs text-[#9eb1cf]">
              Настройте 4 тайника дома, облик Патронуса, QR-код для кафе и
              MP4-ролик Шляпы.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть мастерскую"
            className="cinema-btn-obsidian flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#c5d4ec]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-[#e6b85c]/18 bg-[#040a1a]/90 px-5 py-2.5">
          {[
            { id: 'caches' as WorkshopTab, label: 'Тайники и Патронус' },
            { id: 'cafe_qr' as WorkshopTab, label: 'Кафе (QR и MP4)' },
            { id: 'live_monitor' as WorkshopTab, label: 'Пульт (онлайн)' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'cinema-btn-gold'
                  : 'text-[#9eb1cf] hover:bg-[#0e1b38] hover:text-[#fff3cf]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="cinema-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {tab === 'caches' && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="obs-password"
                    className="block text-xs font-semibold text-[#f3d082]"
                  >
                    Стартовый пароль портала
                  </label>
                  <input
                    id="obs-password"
                    type="text"
                    value={draft.startPassword}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        startPassword: e.target.value,
                      }))
                    }
                    className="cinema-input mt-1 w-full rounded-xl px-3 py-2 font-mono text-sm font-bold"
                  />
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#f3d082]">
                    Тип Патронуса и деревянного пазла
                  </span>
                  <div className="mt-1 grid grid-cols-2 gap-1.5 rounded-xl border border-[#e6b85c]/25 bg-[#040916] p-1">
                    {(
                      [
                        { id: 'fox', label: 'Лиса' },
                        { id: 'owl', label: 'Сова' },
                      ] as { id: PatronusAnimal; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            patronusAnimal: opt.id,
                          }))
                        }
                        className={`rounded-lg py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                          draft.patronusAnimal === opt.id
                            ? 'cinema-btn-patronus'
                            : 'text-[#9eb1cf] hover:text-[#fff3cf]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="cinema-inset-surface flex flex-wrap items-center justify-between gap-3 rounded-xl p-3">
                <div>
                  <p className="text-xs font-semibold text-[#cbefff]">
                    Снег и замёрзшая Шляпа (пока пазл не собран)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#9eb1cf]">
                    В 3D-обсерватории падает снег, а Шляпа напоминает, что прошло 3 дня без пазла; после победы снег тает.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.winterSnow !== false}
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      winterSnow: p.winterSnow === false,
                    }))
                  }
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                    draft.winterSnow !== false
                      ? 'cinema-btn-patronus'
                      : 'cinema-btn-obsidian text-[#9eb1cf]'
                  }`}
                >
                  {draft.winterSnow !== false ? 'Снег включён' : 'Снег выключен'}
                </button>
              </div>

              {(
                [
                  {
                    num: 1 as const,
                    key: 'cache1Text' as const,
                    title: 'Тайник №1 (свёрток с 2 металлическими головоломками)',
                  },
                  {
                    num: 2 as const,
                    key: 'cache2Text' as const,
                    title:
                      'Тайник №2 (белая шкатулка + краски; внутри 6–8 деталей пазла)',
                  },
                  {
                    num: 3 as const,
                    key: 'cache3Text' as const,
                    title:
                      'Тайник №3 (предсобранный на 85–90% пазл на плотной основе)',
                  },
                  {
                    num: 4 as const,
                    key: 'cache4Text' as const,
                    title: 'Тайник №4 (финальный подарок Хранительницам)',
                  },
                ]
              ).map((item) => (
                <div
                  key={item.key}
                  className="cinema-inset-surface rounded-xl p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`obs-${item.key}`}
                      className="text-xs font-semibold text-[#cbefff]"
                    >
                      {item.title}
                    </label>
                    <button
                      type="button"
                      disabled={loadingRiddle === item.key}
                      onClick={() => void handleGenerateRiddle(item.num)}
                      className="cinema-btn-obsidian inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50 whitespace-nowrap"
                    >
                      {loadingRiddle === item.key ? (
                        <Loader2
                          className="h-3 w-3 animate-spin text-[#7dd3fc]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Wand2 className="h-3 w-3 text-[#e6b85c]" aria-hidden="true" />
                      )}
                      <span>Загадка Букли</span>
                    </button>
                  </div>
                  <textarea
                    id={`obs-${item.key}`}
                    rows={2}
                    value={draft[item.key]}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, [item.key]: e.target.value }))
                    }
                    className="cinema-input mt-2 w-full rounded-lg p-2.5 text-xs leading-relaxed text-[#e8eef9]"
                  />
                </div>
              ))}
            </>
          )}

          {tab === 'cafe_qr' && (
            <div className="space-y-4">
              <div className="cinema-inset-surface rounded-xl p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="mx-auto shrink-0 rounded-xl border border-[#e6b85c]/45 bg-[#fef8eb] p-2 sm:mx-0">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt="QR-код для столика в кафе"
                        className="h-36 w-36"
                      />
                    ) : (
                      <div className="flex h-36 w-36 items-center justify-center text-slate-700">
                        <QrCode className="h-10 w-10" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <h3 className="text-sm font-bold text-[#fff3cf]">
                      QR-код на столик в кафе (?after=minsk)
                    </h3>
                    <p className="text-xs leading-relaxed text-[#c5d4ec]">
                      Распечатайте эту карточку и заранее прикрепите на столик в
                      кафе. После сканирования телефоном откроется алая печать и
                      послание Шляпы с паролем{' '}
                      <strong className="font-mono text-[#f3d082]">
                        {draft.startPassword}
                      </strong>
                      .
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleDownloadQrPng()}
                        className="cinema-btn-gold inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Скачать QR-карточку (PNG)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onSaveConfig(draft);
                          onClose();
                          onPreviewCafeScene();
                        }}
                        className="cinema-btn-obsidian inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
                        <span>Тест сцены в кафе</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="cinema-inset-surface space-y-3 rounded-xl p-4">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#fff3cf]">
                    <Film className="h-4 w-4 text-[#e6b85c]" aria-hidden="true" />
                    <span>MP4-видео Распределительной шляпы</span>
                  </h3>
                  <p className="mt-1 text-xs text-[#c5d4ec]">
                    Статус на сервере:{' '}
                    {videoStatus?.exists ? (
                      <span className="font-semibold text-emerald-300 tabular-nums">
                        Видео Шляпы подключено ({videoStatus.url},{' '}
                        {Math.round((videoStatus.sizeBytes ?? 0) / 1024)} КБ)
                      </span>
                    ) : (
                      <span className="text-[#f3d082]">
                        Встроенное видео Шляпы готово
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <label className="cinema-btn-obsidian inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap">
                    {uploadingVideo ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e6b85c]" aria-hidden="true" />
                    ) : (
                      <Upload className="h-3.5 w-3.5 text-[#e6b85c]" aria-hidden="true" />
                    )}
                    <span>
                      {uploadingVideo
                        ? 'Загружаю...'
                        : 'Заменить MP4 на сервере (для QR)'}
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/quicktime,video/webm"
                      onChange={handleServerVideoUpload}
                      className="hidden"
                    />
                  </label>

                  <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#e6b85c]/22 bg-[#071128] px-3 py-1.5 text-xs font-semibold text-[#c5d4ec] transition-colors hover:border-[#e6b85c]/50 hover:text-[#fff3cf] whitespace-nowrap">
                    <Film className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {localTestVideoUrl
                        ? 'Локальный тест выбран'
                        : 'Выбрать локальный MP4 (тест)'}
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm"
                      onChange={handleLocalTestVideo}
                      className="hidden"
                    />
                  </label>

                  {videoStatus?.exists && videoStatus.url.startsWith('/media/') && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteServerVideo()}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Вернуть встроенное MP4</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'live_monitor' && (
            <div className="space-y-4">
              <div className="cinema-inset-surface rounded-xl p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="mx-auto shrink-0 rounded-xl border border-[#7dd3fc]/45 bg-[#e0f2fe] p-2 sm:mx-0">
                    {monitorQrDataUrl ? (
                      <img
                        src={monitorQrDataUrl}
                        alt="QR-код для пульта наблюдателя на телефоне"
                        className="h-36 w-36"
                      />
                    ) : (
                      <div className="flex h-36 w-36 items-center justify-center text-slate-700">
                        <QrCode className="h-10 w-10" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#cbefff]">
                      <Eye className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
                      <span>Живой пульт наблюдателя (для вашего телефона)</span>
                    </h3>
                    <p className="text-xs leading-relaxed text-[#c5d4ec]">
                      Наведите камеру своего телефона на этот QR-код и введите
                      PIN <strong className="font-mono text-[#f3d082] tabular-nums">934</strong>. Вы в
                      реальном времени увидите этап девочек, все их фото поделок,
                      сможете подсмотреть кадр с камеры, удалённо засчитать этап
                      и отправить голос Букли или Шляпы прямо на ноутбук!
                    </p>
                    <p className="break-all rounded-lg border border-[#e6b85c]/20 bg-[#040916] px-2.5 py-1.5 font-mono text-[11px] text-[#cbefff]">
                      {monitorUrl}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(monitorUrl);
                          setCopiedMonitorLink(true);
                          window.setTimeout(
                            () => setCopiedMonitorLink(false),
                            2200,
                          );
                        }}
                        className="cinema-btn-obsidian inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap"
                      >
                        {copiedMonitorLink ? (
                          <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
                        )}
                        <span>
                          {copiedMonitorLink
                            ? 'Ссылка скопирована'
                            : 'Копировать ссылку'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenLiveMonitor();
                        }}
                        className="cinema-btn-gold inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Открыть пульт здесь</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="text-xs text-rose-300" role="alert">
              {errorMsg}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e6b85c]/20 bg-[#040a1a]/80 px-5 py-3.5">
          <button
            type="button"
            onClick={() => setDraft({ ...DEFAULT_CHAPTER2_CONFIG })}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#e6b85c]/22 px-3 py-1.5 text-xs font-medium text-[#9eb1cf] transition-colors hover:border-[#e6b85c]/50 hover:text-[#fff3cf] whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Сбросить по умолчанию</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cinema-btn-obsidian inline-flex min-h-[38px] items-center rounded-xl px-4 py-1.5 text-xs font-semibold whitespace-nowrap"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="cinema-btn-gold inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-5 py-1.5 text-xs font-bold whitespace-nowrap"
            >
              {savedNotice && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{savedNotice ? 'Сохранено' : 'Сохранить'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
