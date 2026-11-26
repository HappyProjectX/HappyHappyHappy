import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  Lock,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  HAT_FROST_GREETING_SPEECH,
  PARENT_BYPASS_CODE,
  type VisionStage,
} from '../game/chapter2Data';
import { formatElapsedTime, type GamePhase } from '../game/rules';
import type { VoicePersona } from '../services/aiClient';
import {
  ParentLiveClient,
  type LiveMonitorState,
  type LivePhotoRecord,
} from '../services/liveSyncClient';
import { FiligreeCorners } from './CinematographicFrame';

interface ParentLiveMonitorProps {
  initialPin?: string;
  onExitMonitor: () => void;
}

const PHASE_LABELS: Record<GamePhase, string> = {
  cafe_minsk: 'Сцена в кафе (QR)',
  portal: 'Портал · Шляпа и вход',
  cache1: 'Тайник №1 · Головоломки',
  cache2: 'Тайник №2 · Шкатулка',
  cache3: 'Тайник №3 · Пазл и Патронус',
  victory: 'Финал · Шалость удалась!',
};

const STAGE_LABELS: Record<VisionStage, string> = {
  metal_puzzle: 'Этап 1 · Головоломки',
  painted_casket: 'Этап 2 · Шкатулка',
  assembled_puzzle: 'Этап 3 · Пазл Совы',
};

const QUICK_PHRASES: { label: string; text: string; persona: VoicePersona }[] = [
  {
    label: 'Шляпа замёрзла (3 дня + снег)',
    text: HAT_FROST_GREETING_SPEECH,
    persona: 'hat',
  },
  {
    label: 'Уже близко!',
    text: 'Ух-ух! Милана и Настя, вы уже совсем близко к тайнику — посмотрите чуть внимательнее!',
    persona: 'owl',
  },
  {
    label: 'Подсказка к головоломке',
    text: 'Не спешите и не гните проволоку силой — поверните детальку под другим углом, и замочек откроется!',
    persona: 'owl',
  },
  {
    label: 'Похвала от Шляпы',
    text: 'Хм-м… Браво, Милана и Настя! Настоящие волшебницы Хогвартса — продолжайте в том же духе!',
    persona: 'hat',
  },
];

function formatClock(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export const ParentLiveMonitor: React.FC<ParentLiveMonitorProps> = ({
  initialPin = '',
  onExitMonitor,
}) => {
  const [unlockedPin, setUnlockedPin] = useState<string | null>(() =>
    initialPin.trim() === PARENT_BYPASS_CODE ? PARENT_BYPASS_CODE : null,
  );
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  const [wsConnected, setWsConnected] = useState(false);
  const [liveState, setLiveState] = useState<LiveMonitorState | null>(null);
  const [voiceText, setVoiceText] = useState('');
  const [voicePersona, setVoicePersona] = useState<VoicePersona>('owl');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [peekPending, setPeekPending] = useState(false);
  const [zoomPhoto, setZoomPhoto] = useState<LivePhotoRecord | null>(null);

  const clientRef = useRef<ParentLiveClient | null>(null);

  useEffect(() => {
    if (!unlockedPin) return;
    const client = new ParentLiveClient(unlockedPin, {
      onState: (next) => {
        setLiveState(next);
        setPeekPending(false);
      },
      onConnectionChange: (connected) => setWsConnected(connected),
      onAuthError: () => {
        setUnlockedPin(null);
        setPinError(true);
      },
    });
    clientRef.current = client;
    return () => {
      client.dispose();
      clientRef.current = null;
    };
  }, [unlockedPin]);

  const flashNotice = (msg: string) => {
    setActionNotice(msg);
    window.setTimeout(() => {
      setActionNotice((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === PARENT_BYPASS_CODE) {
      setPinError(false);
      setUnlockedPin(PARENT_BYPASS_CODE);
    } else {
      setPinError(true);
    }
  };

  const handleApproveStage = async (stage: VisionStage) => {
    if (!clientRef.current) return;
    await clientRef.current.approveStage(stage);
    flashNotice(`Команда «Засчитать ${STAGE_LABELS[stage]}» отправлена!`);
  };

  const handleSendVoice = async (text: string, persona: VoicePersona) => {
    const clean = text.trim();
    if (!clean || !clientRef.current) return;
    await clientRef.current.sendVoice(clean, persona);
    setVoiceText('');
    flashNotice(
      persona === 'hat'
        ? 'Голос Шляпы отправлен на ноутбук!'
        : persona === 'pigman'
          ? 'Голос Свиньи-стража отправлен на ноутбук!'
          : persona === 'portrait'
            ? 'Голос сэра Финеаса отправлен на ноутбук!'
            : 'Голос Букли отправлен на ноутбук!',
    );
  };

  const handleRequestPeek = async () => {
    if (!clientRef.current) return;
    setPeekPending(true);
    await clientRef.current.requestPeek();
    window.setTimeout(() => setPeekPending(false), 5000);
  };

  const handleClearHistory = async () => {
    if (!clientRef.current) return;
    await clientRef.current.clearHistory();
    flashNotice('Журнал и старые фото очищены.');
  };

  // PIN Lock Gate
  if (!unlockedPin) {
    return (
      <div
        className="flex min-h-screen w-full items-center justify-center p-4 text-[#e8eef9]"
        style={{
          background:
            'radial-gradient(ellipse at 50% 25%, #0c1b3b 0%, #050b18 70%)',
        }}
      >
        <form
          onSubmit={handlePinSubmit}
          className="cinema-glass relative w-full max-w-sm rounded-2xl p-6"
        >
          <FiligreeCorners tone="gold" size="md" />

          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#e6b85c]/45 bg-[#e6b85c]/14 text-[#f3d082]">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display cinema-gold-title text-lg font-bold">
                Пульт наблюдателя
              </h1>
              <p className="text-xs text-[#9eb1cf]">
                Только для родителей · Милана и Настя
              </p>
            </div>
          </div>

          <label
            htmlFor="monitor-pin"
            className="mt-5 block text-xs font-semibold text-[#f3d082]"
          >
            Введите PIN-код родителей
          </label>
          <input
            id="monitor-pin"
            type="password"
            inputMode="numeric"
            autoFocus
            maxLength={6}
            value={pinInput}
            onChange={(e) => {
              const v = e.target.value;
              setPinInput(v);
              setPinError(false);
              if (v.trim() === PARENT_BYPASS_CODE) {
                setUnlockedPin(PARENT_BYPASS_CODE);
              }
            }}
            placeholder="3 цифры"
            className="cinema-input mt-1.5 min-h-[48px] w-full rounded-xl px-4 py-2 text-center font-mono text-lg tracking-[0.35em] tabular-nums"
          />
          {pinError && (
            <p className="mt-2 text-xs text-rose-300" role="alert">
              Неверный PIN-код.
            </p>
          )}

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={onExitMonitor}
              className="cinema-btn-obsidian inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl px-4 text-xs font-semibold whitespace-nowrap"
            >
              К квесту
            </button>
            <button
              type="submit"
              className="cinema-btn-gold inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl px-4 text-xs font-bold whitespace-nowrap"
            >
              Войти
            </button>
          </div>
        </form>
      </div>
    );
  }

  const quest = liveState?.quest;
  const activeStageToApprove: VisionStage | null =
    quest?.phase === 'cache1' && !quest.cache1Verified
      ? 'metal_puzzle'
      : quest?.phase === 'cache2' && !quest.cache2Verified
        ? 'painted_casket'
        : quest?.phase === 'cache3' && !quest.puzzleVerified
          ? 'assembled_puzzle'
          : null;

  return (
    <div
      className="h-screen w-full overflow-y-auto pb-12 text-[#e8eef9] select-text"
      style={{
        background:
          'linear-gradient(180deg, #060f24 0%, #050b18 45%, #040814 100%)',
      }}
    >
      {/* Sticky Top Header (solid obsidian glass, zero backdrop-blur) */}
      <header className="sticky top-0 z-30 border-b border-[#e6b85c]/22 bg-[#060f23]/96 px-4 py-3 shadow-[0_8px_28px_rgba(2,5,14,0.7)]">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onExitMonitor}
              className="cinema-btn-obsidian inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#c5d4ec]"
              aria-label="Вернуться в квест"
              title="Вернуться в квест"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <div>
              <h1 className="font-display cinema-gold-title text-base font-bold sm:text-lg">
                Пульт наблюдателя · Онлайн
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    liveState?.kidsOnline
                      ? 'text-emerald-300'
                      : 'text-[#f3d082]'
                  }`}
                >
                  {liveState?.kidsOnline ? (
                    <Wifi className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <WifiOff className="h-3 w-3" aria-hidden="true" />
                  )}
                  {liveState?.kidsOnline
                    ? 'Ноутбук девочек в сети'
                    : 'Ожидаю ноутбук девочек'}
                </span>
                <span aria-hidden="true" className="text-[#6e82a3]">
                  ·
                </span>
                <span className="text-[#9eb1cf]">
                  Связь: {wsConnected ? 'живой канал' : 'переподключение…'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleClearHistory()}
            className="cinema-btn-obsidian inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#c5d4ec] hover:border-rose-400/50 hover:text-rose-200 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Очистить журнал</span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-4 px-4 pt-4">
        {actionNotice && (
          <div
            role="status"
            className="rounded-xl border border-emerald-400/40 bg-[#072322]/92 px-3.5 py-2.5 text-xs font-semibold text-emerald-200"
          >
            {actionNotice}
          </div>
        )}

        {/* Current Progress Summary */}
        <section className="cinema-glass relative rounded-2xl p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="cinema-inset-surface rounded-xl p-3">
              <p className="text-[11px] text-[#9eb1cf]">Текущий этап</p>
              <p className="mt-1 text-xs font-bold text-[#fff3cf] sm:text-sm">
                {quest ? PHASE_LABELS[quest.phase] : 'Нет данных'}
              </p>
            </div>
            <div className="cinema-inset-surface rounded-xl p-3">
              <p className="text-[11px] text-[#9eb1cf]">Время в квесте</p>
              <p className="mt-1 flex items-center gap-1.5 font-mono text-sm font-bold text-[#cbefff] tabular-nums">
                <Clock className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
                {formatElapsedTime(quest?.elapsedSeconds ?? 0)}
              </p>
            </div>
            <div className="cinema-inset-surface rounded-xl p-3">
              <p className="text-[11px] text-[#9eb1cf]">Пройдено этапов</p>
              <p className="mt-1 text-sm font-bold text-emerald-300 tabular-nums">
                {[
                  quest?.cache1Verified,
                  quest?.cache2Verified,
                  quest?.puzzleVerified,
                ].filter(Boolean).length}{' '}
                из 3
              </p>
            </div>
            <div className="cinema-inset-surface rounded-xl p-3">
              <p className="text-[11px] text-[#9eb1cf]">Камера ноутбука</p>
              <p
                className={`mt-1 text-xs font-bold sm:text-sm ${
                  quest?.cameraReady ? 'text-emerald-300' : 'text-[#9eb1cf]'
                }`}
              >
                {quest?.cameraReady ? 'Активна' : 'Выключена'}
              </p>
            </div>
          </div>

          {/* Remote Stage Approval */}
          <div className="mt-4 border-t border-[#e6b85c]/18 pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#f3d082]">
                <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                <span>Удалённый зачёт этапа (без подхода к ноутбуку)</span>
              </div>
              {quest && quest.wireHintLevel > 0 && (
                <span className="text-[11px] text-[#f3d082] tabular-nums">
                  Открыто подсказок к головоломкам: {quest.wireHintLevel}/2
                </span>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-2">
              {activeStageToApprove && (
                <button
                  type="button"
                  disabled={!liveState?.kidsOnline}
                  onClick={() => void handleApproveStage(activeStageToApprove)}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl border border-emerald-300/60 bg-gradient-to-b from-emerald-300 to-emerald-500 px-4 py-2 text-xs font-bold text-[#050b18] shadow-lg transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none whitespace-nowrap"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Засчитать сейчас: {STAGE_LABELS[activeStageToApprove]}
                  </span>
                </button>
              )}

              {(
                [
                  { id: 'metal_puzzle' as VisionStage, label: 'Этап 1' },
                  { id: 'painted_casket' as VisionStage, label: 'Этап 2' },
                  { id: 'assembled_puzzle' as VisionStage, label: 'Этап 3' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={!liveState?.kidsOnline}
                  onClick={() => void handleApproveStage(s.id)}
                  className="cinema-btn-obsidian inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold hover:border-emerald-400/55 hover:text-emerald-200 disabled:opacity-45 whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  <span>Засчитать {s.label}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Two-column Control Grid: Peek Camera + Remote Voice */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* On-demand Camera Peek */}
          <section className="cinema-glass rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#fff3cf]">
                <Camera className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
                <span>Подсмотреть кадр с камеры</span>
              </div>
              <button
                type="button"
                disabled={!liveState?.kidsOnline || peekPending}
                onClick={() => void handleRequestPeek()}
                className="cinema-btn-patronus inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{peekPending ? 'Запрашиваю…' : 'Сделать кадр'}</span>
              </button>
            </div>

            <p className="mt-1.5 text-[11px] leading-relaxed text-[#9eb1cf]">
              Снимает 1 кадр по вашему нажатию (когда на ноутбуке открыт этап с
              камерой), не нагружая 3D-сцену.
            </p>

            <div className="cinema-inset-surface mt-3 overflow-hidden rounded-xl">
              {liveState?.peekFrame?.imageDataUrl ? (
                <div>
                  <img
                    src={liveState.peekFrame.imageDataUrl}
                    alt="Кадр с веб-камеры ноутбука"
                    className="aspect-video w-full object-cover"
                  />
                  <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-[#9eb1cf]">
                    <span>Последний кадр</span>
                    <span className="font-mono tabular-nums">
                      {formatClock(liveState.peekFrame.timestamp)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex aspect-video flex-col items-center justify-center p-4 text-center text-xs text-[#9eb1cf]">
                  <Camera className="mb-1.5 h-6 w-6 text-[#e6b85c]/50" aria-hidden="true" />
                  <span>
                    {liveState?.peekFrame?.note ||
                      'Нажмите «Сделать кадр», чтобы взглянуть на обстановку у ноутбука.'}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Remote Voice / Hint Sender */}
          <section className="cinema-glass rounded-2xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#fff3cf]">
                <Volume2 className="h-4 w-4 text-[#e6b85c]" aria-hidden="true" />
                <span>Сказать девочкам голосом</span>
              </div>
              <div className="flex flex-wrap rounded-lg border border-[#e6b85c]/25 bg-[#040916] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setVoicePersona('owl')}
                  className={`rounded-md px-2.5 py-1 font-semibold whitespace-nowrap ${
                    voicePersona === 'owl'
                      ? 'cinema-btn-patronus'
                      : 'text-[#9eb1cf] hover:text-[#fff3cf]'
                  }`}
                >
                  Сова Букля
                </button>
                <button
                  type="button"
                  onClick={() => setVoicePersona('hat')}
                  className={`rounded-md px-2.5 py-1 font-semibold whitespace-nowrap ${
                    voicePersona === 'hat'
                      ? 'cinema-btn-gold'
                      : 'text-[#9eb1cf] hover:text-[#fff3cf]'
                  }`}
                >
                  Шляпа
                </button>
                <button
                  type="button"
                  onClick={() => setVoicePersona('pigman')}
                  className={`rounded-md px-2.5 py-1 font-semibold whitespace-nowrap ${
                    voicePersona === 'pigman'
                      ? 'cinema-btn-gold'
                      : 'text-[#9eb1cf] hover:text-[#fff3cf]'
                  }`}
                >
                  Свинья-страж
                </button>
                <button
                  type="button"
                  onClick={() => setVoicePersona('portrait')}
                  className={`rounded-md px-2.5 py-1 font-semibold whitespace-nowrap ${
                    voicePersona === 'portrait'
                      ? 'cinema-btn-patronus'
                      : 'text-[#9eb1cf] hover:text-[#fff3cf]'
                  }`}
                >
                  Финеас
                </button>
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {QUICK_PHRASES.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  disabled={!liveState?.kidsOnline}
                  onClick={() => void handleSendVoice(p.text, p.persona)}
                  className="cinema-btn-obsidian inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold disabled:opacity-45 whitespace-nowrap"
                >
                  <Sparkles className="h-3 w-3 text-[#e6b85c]" aria-hidden="true" />
                  <span>{p.label}</span>
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendVoice(voiceText, voicePersona);
              }}
              className="mt-3 flex flex-col gap-2"
            >
              <textarea
                rows={3}
                value={voiceText}
                onChange={(e) => setVoiceText(e.target.value)}
                placeholder="Напишите живую подсказку — ноутбук зачитает её голосом Букли или Шляпы и покажет волшебным свитком…"
                className="cinema-input w-full rounded-xl p-3 text-xs leading-relaxed text-[#e8eef9] placeholder:text-[#6e82a3]"
              />
              <button
                type="submit"
                disabled={!liveState?.kidsOnline || !voiceText.trim()}
                className="cinema-btn-gold inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Отправить голос ({voicePersona === 'hat' ? 'Шляпа' : 'Букля'})
                </span>
              </button>
            </form>
          </section>
        </div>

        {/* Submitted Craft Photos Gallery */}
        <section className="cinema-glass rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#fff3cf] tabular-nums">
              <Eye className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
              <span>
                Фото поделок в Магическом Оке ({liveState?.photos.length ?? 0})
              </span>
            </h2>
          </div>

          {!liveState || liveState.photos.length === 0 ? (
            <p className="cinema-inset-surface mt-3 rounded-xl p-4 text-center text-xs text-[#9eb1cf]">
              Как только Милана и Настя сфотографируют головоломку, шкатулку или
              пазл, снимки и ответ Ока сразу появятся здесь.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {liveState.photos.map((photo) => (
                <article
                  key={photo.id}
                  className="cinema-inset-surface overflow-hidden rounded-xl"
                >
                  <button
                    type="button"
                    onClick={() => setZoomPhoto(photo)}
                    className="block w-full bg-black text-left"
                  >
                    <img
                      src={photo.imageDataUrl}
                      alt={STAGE_LABELS[photo.stage]}
                      className="aspect-video w-full object-cover"
                    />
                  </button>
                  <div className="p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[#cbefff] tabular-nums">
                        {STAGE_LABELS[photo.stage]} · попытка {photo.attempt}
                      </span>
                      <span
                        className={`font-semibold ${
                          photo.passed ? 'text-emerald-300' : 'text-[#f3d082]'
                        }`}
                      >
                        {photo.passed ? 'Засчитано' : 'Не засчитано'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#e8eef9]">
                      {photo.reactionText}
                    </p>
                    {!photo.passed && photo.hintText && (
                      <p className="mt-1 text-[11px] text-[#f3d082]/90">
                        Подсказка: {photo.hintText}
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between text-[11px] text-[#9eb1cf]">
                      <span className="font-mono tabular-nums">
                        {formatClock(photo.timestamp)}
                      </span>
                      {!photo.passed && liveState.kidsOnline && (
                        <button
                          type="button"
                          onClick={() => void handleApproveStage(photo.stage)}
                          className="font-semibold text-emerald-300 hover:underline whitespace-nowrap"
                        >
                          Засчитать вручную →
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Live Event Timeline */}
        <section className="cinema-glass rounded-2xl p-4 sm:p-5">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#fff3cf]">
            <MessageSquare className="h-4 w-4 text-[#e6b85c]" aria-hidden="true" />
            <span>Живая лента событий</span>
          </h2>

          {!liveState || liveState.events.length === 0 ? (
            <p className="cinema-inset-surface mt-3 rounded-xl p-4 text-center text-xs text-[#9eb1cf]">
              Событий пока нет — здесь появятся ввод пароля, переходы по этапам,
              открытие подсказок и проверка фото.
            </p>
          ) : (
            <ol className="mt-3 space-y-2">
              {liveState.events.map((ev) => (
                <li
                  key={ev.id}
                  className="cinema-inset-surface rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-[#e8eef9]">
                      {ev.title}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[#9eb1cf] tabular-nums">
                      {formatClock(ev.timestamp)}
                    </span>
                  </div>
                  {ev.detail && (
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#c5d4ec]">
                      {ev.detail}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* Fullscreen Photo Zoom Lightbox */}
      {zoomPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomPhoto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050f]/92 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cinema-glass relative max-h-[92vh] w-full max-w-3xl overflow-hidden rounded-2xl"
          >
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              aria-label="Закрыть фото"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-[#e6b85c]/40 bg-[#050b18]/85 text-[#fff3cf] hover:border-[#f3d082]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <img
              src={zoomPhoto.imageDataUrl}
              alt={STAGE_LABELS[zoomPhoto.stage]}
              className="max-h-[75vh] w-full bg-black object-contain"
            />
            <div className="p-4 text-xs text-[#e8eef9]">
              <p className="font-bold text-[#cbefff] tabular-nums">
                {STAGE_LABELS[zoomPhoto.stage]} ·{' '}
                {formatClock(zoomPhoto.timestamp)}
              </p>
              <p className="mt-1 leading-relaxed">{zoomPhoto.reactionText}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
