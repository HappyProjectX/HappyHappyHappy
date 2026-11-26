import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { FlaskConical, Mail, Sparkles, Volume2, X } from 'lucide-react';
import { magicAudio } from './audio/magicAudio';
import {
  voiceoverManager,
  type VoiceoverSnapshot,
} from './audio/voiceoverManager';
import { FiligreeCorners } from './components/CinematographicFrame';
import { ObservatoryCanvas } from './components/ObservatoryCanvas';
import { ObservatoryHUD } from './components/ObservatoryHUD';
import { ObservatoryStagePanel } from './components/ObservatoryStagePanel';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PortalScreen } from './components/PortalScreen';

const CafeMinskView = lazy(() =>
  import('./components/CafeMinskView').then((m) => ({
    default: m.CafeMinskView,
  })),
);
const ParentLiveMonitor = lazy(() =>
  import('./components/ParentLiveMonitor').then((m) => ({
    default: m.ParentLiveMonitor,
  })),
);
const ParentWorkshopModal = lazy(() =>
  import('./components/ParentWorkshopModal').then((m) => ({
    default: m.ParentWorkshopModal,
  })),
);
const PauseModal = lazy(() =>
  import('./components/PauseModal').then((m) => ({
    default: m.PauseModal,
  })),
);
import {
  GUARDIAN_INITIATION_TEXT,
  HAT_FROST_GREETING_SPEECH,
  PORTAL_HAT_GREETING_SPEECH,
  PORTRAIT_STAGE_LINES,
  POTION_PALETTES,
  loadChapter2Config,
  saveChapter2Config,
  type Chapter2Config,
  type VisionStage,
} from './game/chapter2Data';
import {
  clearLocalQuestProgress,
  clearServerQuestProgress,
  fetchServerQuestProgress,
  loadLocalQuestProgress,
  saveLocalQuestProgress,
  saveServerQuestProgress,
  sendBeaconQuestProgress,
} from './game/progressStorage';
import {
  applyProgressSnapshot,
  awakenPatronusFinale,
  createInitialQuestState,
  createQuestStateAtStage,
  cyclePotionPalette,
  enterCafeMinskMode,
  getBodyState,
  jumpToStage,
  markStageVerified,
  pickMoreProgressedSnapshot,
  proceedToNextStage,
  restartQuest,
  returnToPortal,
  revealWirePuzzleHint,
  setCameraFocus,
  setConfig,
  toProgressSnapshot,
  togglePause,
  unlockPortal,
  type GamePhase,
  type PlayableStageNumber,
  type QuestState,
} from './game/rules';
import {
  HAT_CLICK_LINES,
  LIVING_THEATRE_SCENES,
  PIGMAN_CLICK_LINES,
  createInitialStoryProgress,
  recordDobbyCatch,
  recordOwlLetterOpen,
  recordPeevesBanish,
  recordSnitchCatch,
  type CrimsonOwlLetter,
  type StoryEventKind,
  type StoryProgressState,
} from './game/storyEvents';
import type { VoicePersona } from './services/aiClient';
import { KidsLiveBridge, type ParentCommand } from './services/liveSyncClient';

function parseStageQueryParam(raw: string | null): PlayableStageNumber | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase();
  if (clean === '1' || clean === 'cache1') return 1;
  if (clean === '2' || clean === 'cache2') return 2;
  if (clean === '3' || clean === 'cache3') return 3;
  return null;
}

function formatPhaseToastLabel(phase: GamePhase): string {
  switch (phase) {
    case 'cache1':
      return 'Этап 1 из 3 (Стальные чары)';
    case 'cache2':
      return 'Этап 2 из 3 (Шкатулка хамелеонов)';
    case 'cache3':
      return 'Этап 3 из 3 (Пазл и Патронус)';
    case 'victory':
      return 'Финал квеста (Диплом и Тайник №4)';
    default:
      return 'Звёздная обсерватория';
  }
}

export default function App() {
  const [monitorMode, setMonitorMode] = useState<{
    active: boolean;
    initialPin: string;
  }>(() => {
    if (typeof window === 'undefined') {
      return { active: false, initialPin: '' };
    }
    const params = new URLSearchParams(window.location.search);
    const parentParam = params.get('parent') ?? params.get('monitor');
    if (parentParam !== null) {
      return { active: true, initialPin: parentParam };
    }
    return { active: false, initialPin: '' };
  });

  const bootRestoredRef = useRef<GamePhase | null>(null);

  const [questState, setQuestState] = useState<QuestState>(() => {
    const params =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search)
        : null;
    const isCafeMode = params?.get('after') === 'minsk';
    const isAutostart = params?.get('autostart') === '1';
    const urlStage = parseStageQueryParam(
      params?.get('stage') ?? params?.get('phase') ?? null,
    );
    const baseCfg = loadChapter2Config();
    const urlPatronus = params?.get('p');
    const urlCode = params?.get('code')?.trim();
    const mergedCfg: Chapter2Config = {
      ...baseCfg,
      patronusAnimal:
        urlPatronus === 'owl' || urlPatronus === 'fox'
          ? urlPatronus
          : baseCfg.patronusAnimal,
      startPassword: urlCode || baseCfg.startPassword,
    };

    if (!isCafeMode && urlStage) {
      return createQuestStateAtStage(mergedCfg, urlStage);
    }

    const initial = createInitialQuestState(
      mergedCfg,
      isCafeMode ? 'cafe_minsk' : isAutostart ? 'cache1' : 'portal',
    );

    if (!isCafeMode && !isAutostart) {
      const localSnap = loadLocalQuestProgress();
      if (
        localSnap &&
        localSnap.phase !== 'portal' &&
        localSnap.phase !== 'cafe_minsk'
      ) {
        bootRestoredRef.current = localSnap.phase;
        return applyProgressSnapshot(initial, localSnap);
      }
    }

    return initial;
  });

  const [workshopOpen, setWorkshopOpen] = useState(false);
  const [localTestVideoUrl, setLocalTestVideoUrl] = useState<string | null>(
    null,
  );
  const [muted, setMuted] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraProcessing, setCameraProcessing] = useState(false);
  const [activePersona, setActivePersona] = useState<VoicePersona>('owl');
  const [remoteWhisper, setRemoteWhisper] = useState<{
    id: string;
    text: string;
    persona: VoicePersona;
  } | null>(null);
  const [toastNotice, setToastNotice] = useState<{
    id: string;
    title: string;
    body: string;
    tone: 'gold' | 'potion';
  } | null>(null);
  const [storyProgress, setStoryProgress] = useState<StoryProgressState>(() =>
    createInitialStoryProgress(),
  );
  const [activeOwlLetter, setActiveOwlLetter] =
    useState<CrimsonOwlLetter | null>(null);
  const [vaultCutsceneActive, setVaultCutsceneActive] = useState(false);
  const storyProgressRef = useRef(storyProgress);
  storyProgressRef.current = storyProgress;
  const [voiceSnap, setVoiceSnap] = useState<VoiceoverSnapshot>(() => ({
    enabled: voiceoverManager.isEnabled(),
    isSpeaking: false,
    isLoading: false,
    lastError: null,
  }));

  const liveBridgeRef = useRef<KidsLiveBridge | null>(null);
  const peekGrabberRef = useRef<(() => string | null) | null>(null);
  const whisperTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const serverSaveTimerRef = useRef<number | null>(null);
  const skipNextPersistRef = useRef(false);
  const latestStateRef = useRef<QuestState>(questState);
  latestStateRef.current = questState;
  const questPhaseRef = useRef(questState.phase);
  questPhaseRef.current = questState.phase;

  const userInteractedRef = useRef(false);
  const finaleVideoPlayingRef = useRef(false);
  const theatreTokenRef = useRef(0);
  const theatreSceneIdxRef = useRef(0);
  const pigmanClickIdxRef = useRef(0);
  const hatClickIdxRef = useRef(0);
  const lastVoiceBusyAtRef = useRef(0);
  const voiceSnapRef = useRef(voiceSnap);
  voiceSnapRef.current = voiceSnap;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const cameraActiveRef = useRef(false);
  cameraActiveRef.current = cameraReady || cameraProcessing;

  useEffect(() => voiceoverManager.subscribe(setVoiceSnap), []);

  useEffect(() => {
    if (questState.phase !== 'cache3') {
      setVaultCutsceneActive(false);
    }
  }, [questState.phase]);

  useEffect(() => {
    if (!vaultCutsceneActive) return;
    const safetyTimer = window.setTimeout(() => {
      setVaultCutsceneActive(false);
    }, 45000);
    return () => window.clearTimeout(safetyTimer);
  }, [vaultCutsceneActive]);

  useEffect(() => {
    if (voiceSnap.isSpeaking || voiceSnap.isLoading) {
      lastVoiceBusyAtRef.current = Date.now();
    }
  }, [voiceSnap.isSpeaking, voiceSnap.isLoading]);

  useEffect(() => {
    return () => {
      if (localTestVideoUrl) {
        URL.revokeObjectURL(localTestVideoUrl);
      }
      if (whisperTimerRef.current !== null) {
        window.clearTimeout(whisperTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (serverSaveTimerRef.current !== null) {
        window.clearTimeout(serverSaveTimerRef.current);
      }
    };
  }, [localTestVideoUrl]);

  const showToastNotice = useCallback(
    (title: string, body: string, tone: 'gold' | 'potion' = 'gold') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToastNotice({ id, title, body, tone });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToastNotice((cur) => (cur?.id === id ? null : cur));
      }, 6500);
    },
    [],
  );

  // Show boot recovery banner if resumed from localStorage
  useEffect(() => {
    if (!monitorMode.active && bootRestoredRef.current) {
      const phaseLabel = formatPhaseToastLabel(bootRestoredRef.current);
      bootRestoredRef.current = null;
      showToastNotice(
        'Прогресс восстановлен',
        `Вы продолжаете с сохранённого места: ${phaseLabel}`,
        'gold',
      );
    }
  }, [monitorMode.active, showToastNotice]);

  // Reconcile progress with server disk persistence on startup
  useEffect(() => {
    if (monitorMode.active) return;
    const params =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search)
        : null;
    if (
      params?.get('after') === 'minsk' ||
      params?.get('autostart') === '1' ||
      parseStageQueryParam(
        params?.get('stage') ?? params?.get('phase') ?? null,
      ) !== null
    ) {
      return;
    }

    let cancelled = false;
    void fetchServerQuestProgress().then((payload) => {
      if (cancelled) return;
      const localSnap = loadLocalQuestProgress();
      const chosen = pickMoreProgressedSnapshot(
        localSnap,
        payload.progress,
        payload.resetAt,
      );

      // If parent/player reset more recently than localStorage, revert cleanly to portal
      if (!chosen && localSnap && payload.resetAt) {
        clearLocalQuestProgress();
        skipNextPersistRef.current = true;
        setQuestState((prev) => returnToPortal(prev));
        return;
      }

      if (
        chosen &&
        chosen.phase !== 'portal' &&
        chosen.phase !== 'cafe_minsk'
      ) {
        setQuestState((prev) => {
          const prevSnap = toProgressSnapshot(prev);
          const merged = pickMoreProgressedSnapshot(prevSnap, chosen);
          if (!merged) return prev;
          const isUpgrade =
            merged.phase !== prev.phase ||
            merged.cache1Verified !== prev.cache1Verified ||
            merged.cache2Verified !== prev.cache2Verified ||
            merged.puzzleVerified !== prev.puzzleVerified;
          if (!isUpgrade && prev.phase !== 'portal') {
            return prev;
          }
          const applied = applyProgressSnapshot(prev, merged);
          saveLocalQuestProgress(toProgressSnapshot(applied));
          if (isUpgrade) {
            showToastNotice(
              'Прогресс восстановлен с сервера',
              `Продолжаем: ${formatPhaseToastLabel(applied.phase)}`,
              'gold',
            );
          }
          return applied;
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [monitorMode.active, showToastNotice]);

  // Dual auto-save: immediate localStorage + synced server persistence
  useEffect(() => {
    if (monitorMode.active || questState.phase === 'cafe_minsk') return;
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }

    const snap = toProgressSnapshot(questState);
    if (questState.phase !== 'portal') {
      saveLocalQuestProgress(snap);
    }

    if (serverSaveTimerRef.current !== null) {
      window.clearTimeout(serverSaveTimerRef.current);
    }
    const isCritical =
      questState.phase === 'cache1' ||
      questState.phase === 'cache2' ||
      questState.phase === 'cache3' ||
      questState.phase === 'victory';

    serverSaveTimerRef.current = window.setTimeout(
      () => {
        if (latestStateRef.current.phase !== 'portal') {
          void saveServerQuestProgress(
            toProgressSnapshot(latestStateRef.current),
          );
        }
      },
      isCritical ? 250 : 900,
    );
  }, [
    monitorMode.active,
    questState.phase,
    questState.cache1Verified,
    questState.cache2Verified,
    questState.puzzleVerified,
    questState.wireHintLevel,
    questState.potionPaletteIndex,
    questState.cameraFocus,
    questState.qualityMode,
    questState.config.patronusAnimal,
    Math.floor(questState.elapsedSeconds / 5),
  ]);

  // Flush final progress snapshot via sendBeacon if tab/browser closes unexpectedly
  useEffect(() => {
    if (monitorMode.active || typeof window === 'undefined') return;
    const handlePageHide = () => {
      const cur = latestStateRef.current;
      if (cur.phase === 'portal' || cur.phase === 'cafe_minsk') return;
      const snap = toProgressSnapshot(cur);
      saveLocalQuestProgress(snap);
      sendBeaconQuestProgress(snap);
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, [monitorMode.active]);

  // Sync document.body.dataset.state with quest state machine
  useEffect(() => {
    document.body.dataset.state = monitorMode.active
      ? 'monitor'
      : getBodyState(questState);
  }, [questState, monitorMode.active]);

  // Pause or resume ambient music & voiceover when pause modal toggles
  useEffect(() => {
    magicAudio.setPaused(questState.paused);
    voiceoverManager.setPaused(questState.paused);
  }, [questState.paused]);

  // Smoothly crossfade 'атмосфера обсерватории' (wind, star shimmer, clockwork ticking) across stages
  useEffect(() => {
    if (monitorMode.active) return;
    magicAudio.setAtmospherePhase(questState.phase, questState.cameraFocus);
  }, [monitorMode.active, questState.phase, questState.cameraFocus]);

  // Wake Observatory Atmosphere layer cleanly on first user interaction
  useEffect(() => {
    if (monitorMode.active || typeof window === 'undefined') return;
    const wakeAtmosphere = () => {
      userInteractedRef.current = true;
      if (!magicAudio.isMuted()) {
        magicAudio.startAtmosphere();
      }
      window.removeEventListener('pointerdown', wakeAtmosphere);
      window.removeEventListener('keydown', wakeAtmosphere);
    };
    window.addEventListener('pointerdown', wakeAtmosphere, { passive: true });
    window.addEventListener('keydown', wakeAtmosphere, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', wakeAtmosphere);
      window.removeEventListener('keydown', wakeAtmosphere);
    };
  }, [monitorMode.active]);

  // 1-Hz elapsed timer while playing unpaused
  useEffect(() => {
    if (
      monitorMode.active ||
      questState.phase === 'portal' ||
      questState.phase === 'cafe_minsk' ||
      questState.phase === 'victory' ||
      questState.paused
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setQuestState((prev) => ({
        ...prev,
        elapsedSeconds: prev.elapsedSeconds + 1,
      }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [monitorMode.active, questState.phase, questState.paused]);

  // Voiceover narration for Observatory stages & Patronus finale
  useEffect(() => {
    if (monitorMode.active || questState.paused || muted || !voiceSnap.enabled) {
      return;
    }
    if (questState.phase === 'cache1') {
      setActivePersona('owl');
      void voiceoverManager.speak(questState.config.cache1Text, 'owl');
    } else if (questState.phase === 'cache2') {
      setActivePersona('owl');
      void voiceoverManager.speak(questState.config.cache2Text, 'owl');
    } else if (questState.phase === 'cache3') {
      setActivePersona('owl');
      void voiceoverManager.speak(questState.config.cache3Text, 'owl');
    }
  }, [
    monitorMode.active,
    questState.phase,
    questState.paused,
    questState.config.cache1Text,
    questState.config.cache2Text,
    questState.config.cache3Text,
    questState.config.cache4Text,
    muted,
    voiceSnap.enabled,
  ]);

  const showWhisperBanner = useCallback(
    (id: string, text: string, persona: VoicePersona) => {
      setRemoteWhisper({ id, text, persona });
      if (whisperTimerRef.current !== null) {
        window.clearTimeout(whisperTimerRef.current);
      }
      whisperTimerRef.current = window.setTimeout(() => {
        setRemoteWhisper((cur) => (cur?.id === id ? null : cur));
      }, 14000);
    },
    [],
  );

  // Connect silent kids-side real-time WebSocket bridge when NOT in monitor mode
  useEffect(() => {
    if (monitorMode.active) return;

    const handleParentCommand = (cmd: ParentCommand) => {
      if (cmd.type === 'command:approve_stage') {
        const msg =
          cmd.message ||
          'Магическое Око подтверждает! Испытание выполнено, путь открыт!';
        magicAudio.playSuccessChime();
        setQuestState((prev) => markStageVerified(prev, cmd.stage));
        showWhisperBanner(cmd.id, msg, 'owl');
        setMuted(false);
        magicAudio.setMuted(false);
        voiceoverManager.setMuted(false);
        setActivePersona('owl');
        void voiceoverManager.speak(msg, 'owl', { force: true });
      } else if (cmd.type === 'command:speak') {
        magicAudio.playSelectArtifact();
        showWhisperBanner(cmd.id, cmd.text, cmd.persona);
        setMuted(false);
        magicAudio.setMuted(false);
        voiceoverManager.setMuted(false);
        setActivePersona(cmd.persona);
        void voiceoverManager.speak(cmd.text, cmd.persona, { force: true });
      } else if (cmd.type === 'command:peek_camera') {
        const frame = peekGrabberRef.current?.() ?? null;
        if (frame) {
          liveBridgeRef.current?.publishPeekResponse({
            cameraReady: true,
            imageDataUrl: frame,
          });
        } else {
          const phase = questPhaseRef.current;
          const note =
            phase === 'portal' || phase === 'cafe_minsk' || phase === 'victory'
              ? 'Камера сейчас не открыта (девочки на экране без сканера).'
              : 'Камера на ноутбуке ещё не готова или не подключена.';
          liveBridgeRef.current?.publishPeekResponse({
            cameraReady: false,
            imageDataUrl: null,
            note,
          });
        }
      }
    };

    const bridge = new KidsLiveBridge(handleParentCommand);
    liveBridgeRef.current = bridge;

    return () => {
      bridge.dispose();
      liveBridgeRef.current = null;
    };
  }, [monitorMode.active, showWhisperBanner]);

  // Publish kids quest state changes immediately (and elapsed timer every 5 seconds)
  const elapsedBucket = Math.floor(questState.elapsedSeconds / 5);
  useEffect(() => {
    if (monitorMode.active || !liveBridgeRef.current) return;
    liveBridgeRef.current.publishState({
      phase: questState.phase,
      elapsedSeconds: questState.elapsedSeconds,
      wireHintLevel: questState.wireHintLevel,
      cache1Verified: questState.cache1Verified,
      cache2Verified: questState.cache2Verified,
      puzzleVerified: questState.puzzleVerified,
      paused: questState.paused,
      cameraReady,
      patronusAnimal: questState.config.patronusAnimal,
    });
  }, [
    monitorMode.active,
    questState.phase,
    questState.wireHintLevel,
    questState.cache1Verified,
    questState.cache2Verified,
    questState.puzzleVerified,
    questState.paused,
    questState.config.patronusAnimal,
    cameraReady,
    elapsedBucket,
  ]);

  const handleRestart = useCallback(() => {
    voiceoverManager.stop();
    magicAudio.playSelectArtifact();
    clearLocalQuestProgress();
    skipNextPersistRef.current = true;
    liveBridgeRef.current?.publishActivity('stage', 'Квест перезапущен заново');
    setQuestState((prev) => {
      const next = restartQuest(prev);
      const snap = toProgressSnapshot(next);
      saveLocalQuestProgress(snap);
      void clearServerQuestProgress(snap);
      return next;
    });
  }, []);

  const handleReturnTitle = useCallback(() => {
    voiceoverManager.stop();
    clearLocalQuestProgress();
    void clearServerQuestProgress();
    skipNextPersistRef.current = true;
    if (
      typeof window !== 'undefined' &&
      window.location.search.includes('after=minsk')
    ) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    setQuestState((prev) => returnToPortal(prev));
  }, []);

  const handleTogglePause = useCallback(() => {
    setQuestState((prev) => togglePause(prev));
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      magicAudio.setMuted(next);
      voiceoverManager.setMuted(next);
      if (!next) {
        magicAudio.startMusic();
      }
      return next;
    });
  }, []);

  const handleToggleVoice = useCallback(() => {
    voiceoverManager.setEnabled(!voiceoverManager.isEnabled());
  }, []);

  const handleReplayVoice = useCallback(
    (text: string, persona: VoicePersona = 'narrator') => {
      userInteractedRef.current = true;
      theatreTokenRef.current += 1;
      if (muted) {
        setMuted(false);
        magicAudio.setMuted(false);
        voiceoverManager.setMuted(false);
      }
      setActivePersona(persona);
      void voiceoverManager.speak(text, persona, { force: true });
    },
    [muted],
  );

  const handleToggleCameraFocus = useCallback(() => {
    magicAudio.playSelectArtifact();
    setQuestState((prev) =>
      setCameraFocus(prev, prev.cameraFocus === 'room' ? 'hall' : 'room'),
    );
  }, []);

  const handleSaveConfig = useCallback((cfg: Chapter2Config) => {
    const saved = saveChapter2Config(cfg);
    setQuestState((prev) => setConfig(prev, saved));
  }, []);

  const handleUnlockPortal = useCallback(
    (
      enteredPassword: string,
      startStage: PlayableStageNumber = 1,
    ): boolean => {
      const { nextState, unlocked } = unlockPortal(
        questState,
        enteredPassword,
        startStage,
      );
      if (!unlocked) {
        liveBridgeRef.current?.publishActivity(
          'input',
          'Попытка входа в портал (неверное слово)',
          enteredPassword.trim() ? `Ввели: «${enteredPassword.trim()}»` : 'Пустое поле',
          false,
        );
        return false;
      }
      liveBridgeRef.current?.publishActivity(
        'stage',
        startStage > 1
          ? `Портал открыт сразу с ${startStage} этапа!`
          : 'Портал открыт!',
        startStage > 1
          ? `Первые ${startStage - 1} эт. отмечены пройденными`
          : `Ввели слово: «${enteredPassword.trim() || 'ЛЮМОС'}»`,
        true,
      );
      if (muted) {
        setMuted(false);
        magicAudio.setMuted(false);
        voiceoverManager.setMuted(false);
      }
      magicAudio.playWaxSealBreak();
      magicAudio.startMusic();
      const snap = toProgressSnapshot(nextState);
      saveLocalQuestProgress(snap);
      void saveServerQuestProgress(snap);
      setQuestState(nextState);
      if (startStage > 1) {
        showToastNotice(
          `Открыт ${formatPhaseToastLabel(nextState.phase)}`,
          'Предыдущие этапы отмечены пройденными на карте созвездий.',
          'gold',
        );
      }
      return true;
    },
    [questState, muted, showToastNotice],
  );

  const handleJumpToStage = useCallback(
    (stage: PlayableStageNumber) => {
      if (muted) {
        setMuted(false);
        magicAudio.setMuted(false);
        voiceoverManager.setMuted(false);
      }
      magicAudio.playWaxSealBreak();
      magicAudio.startMusic();
      setQuestState((prev) => {
        const next = jumpToStage(prev, stage);
        const snap = toProgressSnapshot(next);
        saveLocalQuestProgress(snap);
        void saveServerQuestProgress(snap);
        showToastNotice(
          `Переход: ${formatPhaseToastLabel(next.phase)}`,
          stage > 1
            ? 'Предыдущие созвездия отмечены зажжёнными.'
            : 'Вы начали с первого этапа.',
          'gold',
        );
        return next;
      });
      liveBridgeRef.current?.publishActivity(
        'stage',
        `Переход на этап ${stage}`,
        'Выбрано на карте созвездий обсерватории',
        true,
      );
    },
    [muted, showToastNotice],
  );

  const handleRevealWireHint = useCallback(() => {
    magicAudio.playSelectArtifact();
    setQuestState((prev) => revealWirePuzzleHint(prev));
  }, []);

  const handleStageVerified = useCallback((stage: VisionStage) => {
    magicAudio.playSuccessChime();
    if (stage === 'assembled_puzzle') {
      setVaultCutsceneActive(true);
    }
    setQuestState((prev) => markStageVerified(prev, stage));
  }, []);

  const handleProceedNextStage = useCallback(() => {
    magicAudio.playSelectArtifact();
    setQuestState((prev) => proceedToNextStage(prev));
  }, []);

  const handleAwakenPatronus = useCallback(() => {
    magicAudio.playVictoryFanfare();
    liveBridgeRef.current?.publishActivity(
      'victory',
      'Пробудили Патронуса «Экспекто Патронум!»',
      'Квест завершён, открыт Тайник №4 «Шалость удалась!».',
      true,
    );
    setQuestState((prev) => awakenPatronusFinale(prev));
  }, []);

  const handleSpellAttempt = useCallback((text: string, matched: boolean) => {
    liveBridgeRef.current?.publishActivity(
      'input',
      matched
        ? 'Верно ввели заклинание Патронуса!'
        : 'Попытка ввода заклинания Патронуса',
      `Ввели: «${text.trim() || 'пусто'}»`,
      matched,
    );
  }, []);

  const handleCafeUnlockSound = useCallback(() => {
    if (muted) {
      setMuted(false);
      magicAudio.setMuted(false);
      voiceoverManager.setMuted(false);
    }
    magicAudio.playWaxSealBreak();
    magicAudio.startMusic();
  }, [muted]);

  const handleEnterCafePreview = useCallback(() => {
    voiceoverManager.stop();
    setQuestState((prev) => enterCafeMinskMode(prev));
  }, []);

  const handleFireworkLaunch = useCallback(() => {
    magicAudio.playFireworkBurst();
  }, []);

  const handleFinaleVideoPlayingChange = useCallback(
    (playing: boolean) => {
      finaleVideoPlayingRef.current = playing;
      if (playing) {
        theatreTokenRef.current += 1;
        voiceoverManager.stop();
      }
      magicAudio.setPaused(questState.paused || playing);
    },
    [questState.paused],
  );

  const handleFinaleDiplomaOpen = useCallback(() => {
    magicAudio.setPaused(questState.paused);
    if (!monitorMode.active && !questState.paused && !muted && voiceSnap.enabled) {
      theatreTokenRef.current += 1;
      setActivePersona('hat');
      void voiceoverManager.speak(
        `${GUARDIAN_INITIATION_TEXT} ${questState.config.cache4Text}`,
        'hat',
      );
    }
  }, [
    monitorMode.active,
    questState.paused,
    muted,
    voiceSnap.enabled,
    questState.config.cache4Text,
  ]);

  const handleSpeakPortalHat = useCallback(() => {
    const curPhase = questPhaseRef.current;
    const phaseKey =
      curPhase === 'portal' ||
      curPhase === 'cache1' ||
      curPhase === 'cache2' ||
      curPhase === 'cache3' ||
      curPhase === 'victory'
        ? curPhase
        : 'portal';
    const clickIdx = hatClickIdxRef.current;
    hatClickIdxRef.current = clickIdx + 1;

    const snowEnabled =
      latestStateRef.current.config.winterSnow !== false &&
      !latestStateRef.current.puzzleVerified &&
      phaseKey !== 'victory';

    const pool = snowEnabled
      ? HAT_CLICK_LINES[phaseKey]
      : HAT_CLICK_LINES[phaseKey].filter(
          (l) => !l.includes('три дня') && !l.includes('снег'),
        );
    const activePool = pool.length > 0 ? pool : HAT_CLICK_LINES[phaseKey];
    const line =
      phaseKey === 'portal' && clickIdx === 0
        ? snowEnabled
          ? HAT_FROST_GREETING_SPEECH
          : PORTAL_HAT_GREETING_SPEECH
        : activePool[clickIdx % activePool.length];

    showToastNotice(
      snowEnabled ? 'Замёрзшая Шляпа' : 'Распределительная шляпа',
      line,
      snowEnabled ? 'potion' : 'gold',
    );
    liveBridgeRef.current?.publishActivity(
      'input',
      'Девочки нажали на 3D-Шляпу послушать подсказку',
    );
    handleReplayVoice(line, 'hat');
  }, [handleReplayVoice, showToastNotice]);

  const handleClickTalkingPortrait = useCallback(() => {
    magicAudio.playPortraitChime();
    const curPhase = questPhaseRef.current;
    const key =
      curPhase === 'portal' ||
      curPhase === 'cache1' ||
      curPhase === 'cache2' ||
      curPhase === 'cache3' ||
      curPhase === 'victory'
        ? curPhase
        : 'portal';
    const line = PORTRAIT_STAGE_LINES[key];
    liveBridgeRef.current?.publishActivity(
      'input',
      'Девочки нажали на Говорящий портрет в Выручай-комнате',
    );
    showToastNotice('Сэр Финеас · Выручай-комната', line, 'gold');
    handleReplayVoice(line, 'portrait');
  }, [handleReplayVoice, showToastNotice]);

  const handleClickCauldron = useCallback(() => {
    magicAudio.playCauldronBubble();
    setQuestState((prev) => {
      const next = cyclePotionPalette(prev);
      const palette =
        POTION_PALETTES[next.potionPaletteIndex % POTION_PALETTES.length] ??
        POTION_PALETTES[0];
      showToastNotice(
        'Котёл зелий Выручай-комнаты',
        `Цвет эликсира изменён: «${palette.label}»`,
        'potion',
      );
      liveBridgeRef.current?.publishActivity(
        'input',
        'Девочки перемешали Котёл зелий',
        `Оттенок эликсира: ${palette.label}`,
      );
      return next;
    });
  }, [showToastNotice]);

  const handleStoryEventSpawned = useCallback(
    (kind: StoryEventKind) => {
      if (kind === 'peeves') {
        magicAudio.playPeevesLaugh();
        showToastNotice(
          'Полтергейст Пивз в Выручай-комнате!',
          'Он гасит свечи и трясёт раму сэра Финеаса — нажмите на Пивза, чтобы прогнать шалуна!',
          'potion',
        );
        liveBridgeRef.current?.publishActivity(
          'stage',
          'Появился полтергейст Пивз',
        );
      } else if (kind === 'owl_letter') {
        magicAudio.playOwlPostChime();
        showToastNotice(
          'Летящая совиная почта!',
          'Букля взлетела под купол — нажмите на парящий алый конверт с печатью.',
          'gold',
        );
      } else if (kind === 'golden_snitch') {
        showToastNotice(
          'Крылатый ключ Дедала в зале!',
          'Ловите зачарованный бронзовый ключ в полёте нажатием — +100 очков факультету!',
          'gold',
        );
      } else if (kind === 'dobby') {
        liveBridgeRef.current?.publishActivity(
          'stage',
          'Добби с полосатым носком заглянул в обсерваторию',
        );
      }
    },
    [showToastNotice],
  );

  const handleCatchDobby = useCallback(() => {
    magicAudio.playDobbySnap();
    const outcome = recordDobbyCatch(
      storyProgressRef.current,
      questPhaseRef.current,
    );
    setStoryProgress(outcome.nextState);
    showToastNotice(outcome.title, outcome.body, 'gold');
    handleReplayVoice(outcome.speechText, outcome.persona);
    liveBridgeRef.current?.publishActivity(
      'input',
      'Девочки нажали на Добби с носком свободы!',
      `Очки: ${outcome.nextState.housePoints}`,
      true,
    );
  }, [handleReplayVoice, showToastNotice]);

  const handleCatchSnitch = useCallback(() => {
    magicAudio.playSnitchCatch();
    const outcome = recordSnitchCatch(storyProgressRef.current);
    setStoryProgress(outcome.nextState);
    showToastNotice(outcome.title, outcome.body, 'gold');
    handleReplayVoice(outcome.speechText, outcome.persona);
    liveBridgeRef.current?.publishActivity(
      'input',
      'Милана и Настя поймали Крылатый ключ Дедала!',
      `+100 очков · Всего: ${outcome.nextState.housePoints}`,
      true,
    );
  }, [handleReplayVoice, showToastNotice]);

  const handleBanishPeeves = useCallback(() => {
    magicAudio.playPeevesBanish();
    const outcome = recordPeevesBanish(storyProgressRef.current);
    setStoryProgress(outcome.nextState);
    showToastNotice(outcome.title, outcome.body, 'gold');
    handleReplayVoice(outcome.speechText, outcome.persona);
    liveBridgeRef.current?.publishActivity(
      'input',
      'Девочки прогнали полтергейста Пивза!',
      `Очки: ${outcome.nextState.housePoints}`,
      true,
    );
  }, [handleReplayVoice, showToastNotice]);

  const handleOpenOwlLetter = useCallback(() => {
    magicAudio.playWaxSealBreak();
    const outcome = recordOwlLetterOpen(
      storyProgressRef.current,
      questPhaseRef.current,
    );
    setStoryProgress(outcome.nextState);
    if (outcome.letter) {
      setActiveOwlLetter(outcome.letter);
    }
    handleReplayVoice(outcome.speechText, outcome.persona);
    liveBridgeRef.current?.publishActivity(
      'input',
      'Девочки открыли алое письмо совиной почты',
      outcome.letter?.title,
      true,
    );
  }, [handleReplayVoice]);

  const handleClickPigmanGuard = useCallback(() => {
    magicAudio.playPigmanInteract();
    const curPhase = questPhaseRef.current;
    const phaseKey =
      curPhase === 'portal' ||
      curPhase === 'cache1' ||
      curPhase === 'cache2' ||
      curPhase === 'cache3' ||
      curPhase === 'victory'
        ? curPhase
        : 'cache1';
    const pool = PIGMAN_CLICK_LINES[phaseKey];
    const idx = pigmanClickIdxRef.current;
    pigmanClickIdxRef.current = idx + 1;
    const line = pool[idx % pool.length];

    showToastNotice('Свинья-страж у ворот', line, 'gold');
    handleReplayVoice(line, 'pigman');
    liveBridgeRef.current?.publishActivity(
      'input',
      'Девочки нажали на Свинью-стража у Гоблинских ворот',
    );
  }, [handleReplayVoice, showToastNotice]);

  const handleClickGoblinGate = useCallback(
    (unlocked: boolean) => {
      if (unlocked) {
        magicAudio.playSelectArtifact();
        const line =
          'Свин-страж уже отпер сейф ключом — сокровище сияет внутри! Скорее пробудите Патронуса!';
        showToastNotice('Гоблинский сейф открыт!', line, 'potion');
        if (
          userInteractedRef.current &&
          !mutedRef.current &&
          voiceSnapRef.current.enabled &&
          !voiceSnapRef.current.isSpeaking
        ) {
          handleReplayVoice(line, 'pigman');
        }
      } else {
        magicAudio.playWrongHint();
        const line =
          'Рядом кружит крылатый ключ: пройдите 3-й этап квеста, и свин-страж отопрёт им сейф!';
        showToastNotice('Запертый Гоблинский сейф', line, 'gold');
      }
    },
    [handleReplayVoice, showToastNotice],
  );

  const handleGoblinCatchKey = useCallback(() => {
    magicAudio.playSnitchCatch();
    showToastNotice(
      'Свин поймал крылатый ключ!',
      'Смотрите: он бежит к замку Гоблинского сейфа…',
      'gold',
    );
  }, [showToastNotice]);

  const handleGoblinGateUnlocked = useCallback(() => {
    magicAudio.playGoblinGateUnlock();
    showToastNotice(
      'Ключ провернулся в замке!',
      'Засовы отходят, тяжёлая дверца сейфа открывается…',
      'potion',
    );
  }, [showToastNotice]);

  const handleGoblinVaultOpened = useCallback(() => {
    const line =
      'Ура-а! Ключ провернулся, и я открыл гоблинский сейф! Смотрите, какое сокровище сияет внутри! Милана и Настя, теперь пробудите Патронуса!';
    showToastNotice('Гоблинский сейф открыт! Сокровище внутри!', line, 'gold');
    if (
      userInteractedRef.current &&
      !mutedRef.current &&
      voiceSnapRef.current.enabled
    ) {
      theatreTokenRef.current += 1;
      setActivePersona('pigman');
      void voiceoverManager.speak(line, 'pigman');
    }
    liveBridgeRef.current?.publishActivity(
      'stage',
      'Свин-страж отпер Гоблинский сейф ключом!',
      'Дверца распахнута, сокровище сияет внутри',
      true,
    );
  }, [showToastNotice]);

  // Autonomous Living Theatre: characters spontaneously converse & move across the hall without voice input
  useEffect(() => {
    if (
      monitorMode.active ||
      questState.paused ||
      questState.phase === 'cafe_minsk' ||
      cameraReady ||
      cameraProcessing ||
      vaultCutsceneActive ||
      Boolean(activeOwlLetter) ||
      workshopOpen ||
      Boolean(remoteWhisper)
    ) {
      theatreTokenRef.current += 1;
      return;
    }

    const phaseKey =
      questState.phase === 'portal' ||
      questState.phase === 'cache1' ||
      questState.phase === 'cache2' ||
      questState.phase === 'cache3' ||
      questState.phase === 'victory'
        ? questState.phase
        : 'portal';

    const snowEnabled =
      questState.config.winterSnow !== false &&
      !questState.puzzleVerified &&
      phaseKey !== 'victory';

    const rawScenes = LIVING_THEATRE_SCENES[phaseKey];
    const scenes = snowEnabled
      ? rawScenes
      : rawScenes.filter((s) => !s.id.includes('-frost-'));
    if (!scenes || scenes.length === 0) return;

    theatreSceneIdxRef.current = 0;

    let cancelled = false;
    let timerId: number | null = null;

    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      });

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        void runScene();
      }, delayMs);
    };

    const runScene = async () => {
      if (cancelled) return;
      if (
        finaleVideoPlayingRef.current ||
        voiceSnapRef.current.isSpeaking ||
        voiceSnapRef.current.isLoading
      ) {
        scheduleNext(5500);
        return;
      }

      const msSinceVoice = Date.now() - lastVoiceBusyAtRef.current;
      if (lastVoiceBusyAtRef.current > 0 && msSinceVoice < 8500) {
        scheduleNext(8500 - msSinceVoice + 800);
        return;
      }

      const token = ++theatreTokenRef.current;
      const idx = theatreSceneIdxRef.current % scenes.length;
      theatreSceneIdxRef.current += 1;
      const scene = scenes[idx];

      for (const line of scene.lines) {
        if (
          cancelled ||
          token !== theatreTokenRef.current ||
          finaleVideoPlayingRef.current ||
          cameraActiveRef.current
        ) {
          break;
        }

        setActivePersona(line.persona);
        showToastNotice(line.speakerLabel, line.text, line.tone);

        const canSpeakAloud =
          userInteractedRef.current &&
          !mutedRef.current &&
          voiceSnapRef.current.enabled;

        if (canSpeakAloud) {
          const completed = await voiceoverManager.speak(
            line.text,
            line.persona,
          );
          if (!completed || cancelled || token !== theatreTokenRef.current) {
            break;
          }
          await sleep(650);
        } else {
          await sleep(4300);
        }
      }

      if (!cancelled) {
        scheduleNext(14500);
      }
    };

    scheduleNext(questState.phase === 'portal' ? 4500 : 10500);

    return () => {
      cancelled = true;
      theatreTokenRef.current += 1;
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };
  }, [
    monitorMode.active,
    questState.paused,
    questState.phase,
    questState.puzzleVerified,
    questState.config.winterSnow,
    cameraReady,
    cameraProcessing,
    vaultCutsceneActive,
    activeOwlLetter,
    workshopOpen,
    remoteWhisper,
    showToastNotice,
  ]);

  const handleExitMonitor = useCallback(() => {
    if (typeof window !== 'undefined' && window.location.search) {
      const url = new URL(window.location.href);
      url.searchParams.delete('parent');
      url.searchParams.delete('monitor');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
    setMonitorMode({ active: false, initialPin: '' });
  }, []);

  // Global keyboard shortcuts (suppressed while typing or modal open)
  useEffect(() => {
    if (monitorMode.active) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (activeOwlLetter) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setActiveOwlLetter(null);
        }
        return;
      }

      if (workshopOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setWorkshopOpen(false);
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (questState.phase === 'portal' || questState.phase === 'cafe_minsk') {
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (questState.phase !== 'victory') {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }

      if (e.code === 'KeyM') {
        handleToggleMute();
      } else if (e.code === 'KeyR' && questState.phase !== 'victory') {
        handleRestart();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    monitorMode.active,
    activeOwlLetter,
    workshopOpen,
    questState.phase,
    handleTogglePause,
    handleToggleMute,
    handleRestart,
  ]);

  if (monitorMode.active) {
    return (
      <Suspense fallback={null}>
        <ParentLiveMonitor
          initialPin={monitorMode.initialPin}
          onExitMonitor={handleExitMonitor}
        />
      </Suspense>
    );
  }

  const lightweightCameraMode = cameraReady || cameraProcessing;

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#050b18] select-none">
      {/* Astral Patronus Observatory + Room of Requirement 3D Scene */}
      <ObservatoryCanvas
        questState={questState}
        isHatSpeaking={voiceSnap.isSpeaking && activePersona === 'hat'}
        isPortraitSpeaking={
          voiceSnap.isSpeaking && activePersona === 'portrait'
        }
        isPigmanSpeaking={
          voiceSnap.isSpeaking && activePersona === 'pigman'
        }
        isOwlSpeaking={voiceSnap.isSpeaking && activePersona === 'owl'}
        lightweightCameraMode={lightweightCameraMode}
        onFireworkLaunch={handleFireworkLaunch}
        onClickSortingHat={handleSpeakPortalHat}
        onClickTalkingPortrait={handleClickTalkingPortrait}
        onClickCauldron={handleClickCauldron}
        onStoryEventSpawned={handleStoryEventSpawned}
        onCatchDobby={handleCatchDobby}
        onCatchSnitch={handleCatchSnitch}
        onBanishPeeves={handleBanishPeeves}
        onOpenOwlLetter={handleOpenOwlLetter}
        onClickPigmanGuard={handleClickPigmanGuard}
        onClickGoblinGate={handleClickGoblinGate}
        onGoblinCatchKey={handleGoblinCatchKey}
        onGoblinGateUnlocked={handleGoblinGateUnlocked}
        onGoblinVaultOpened={handleGoblinVaultOpened}
        onGoblinCutsceneChange={setVaultCutsceneActive}
      />

      {/* Sleek Auto-Save Recovery / Cauldron Elixir / Portrait Notice */}
      {toastNotice && !remoteWhisper && (
        <div
          role="status"
          aria-live="polite"
          className="cinema-glass pointer-events-auto fixed left-1/2 top-14 z-30 w-[92%] max-w-sm -translate-x-1/2 rounded-2xl p-3 sm:left-auto sm:right-16 sm:top-4 sm:translate-x-0"
        >
          <FiligreeCorners
            tone={toastNotice.tone === 'potion' ? 'patronus' : 'gold'}
            size="sm"
          />
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#e6b85c]/45 bg-[#e6b85c]/14 text-[#f3d082]">
                {toastNotice.tone === 'potion' ? (
                  <FlaskConical className="h-3.5 w-3.5 text-[#7dd3fc]" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </div>
              <div>
                <p className="text-xs font-semibold tracking-wide text-[#f3d082]">
                  {toastNotice.title}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#e8eef9]">
                  {toastNotice.body}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setToastNotice(null)}
              aria-label="Закрыть уведомление"
              className="cinema-btn-obsidian flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#9eb1cf]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* In-World Owl/Hat Magical Whisper Banner (sent remotely from Parent Console) */}
      {remoteWhisper && (
        <div
          role="status"
          aria-live="polite"
          className="cinema-glass pointer-events-auto fixed left-1/2 top-16 z-40 w-[92%] max-w-lg -translate-x-1/2 rounded-2xl p-4"
        >
          <FiligreeCorners
            tone={remoteWhisper.persona === 'hat' ? 'gold' : 'patronus'}
            size="sm"
          />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#e6b85c]/45 bg-[#e6b85c]/14 text-[#f3d082]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-semibold tracking-wide text-[#e6b85c]">
                  {remoteWhisper.persona === 'hat'
                    ? 'Слово Распределительной шляпы'
                    : remoteWhisper.persona === 'portrait'
                      ? 'Слово портрета сэра Финеаса'
                      : remoteWhisper.persona === 'pigman'
                        ? 'Голос Свиньи-стража'
                        : 'Шёпот совы Букли'}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#fff3cf] sm:text-sm">
                  {remoteWhisper.text}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  handleReplayVoice(remoteWhisper.text, remoteWhisper.persona)
                }
                aria-label="Повторить сообщение"
                className="cinema-btn-obsidian flex h-8 w-8 items-center justify-center rounded-lg"
              >
                <Volume2 className="h-3.5 w-3.5 text-[#e6b85c]" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setRemoteWhisper(null)}
                aria-label="Закрыть сообщение"
                className="cinema-btn-obsidian flex h-8 w-8 items-center justify-center rounded-lg text-[#9eb1cf]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Crimson Hogwarts Owl Post Letter Modal */}
      {activeOwlLetter && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeOwlLetter.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#03060f]/75 px-4 py-6"
        >
          <div className="cinema-glass relative w-full max-w-md rounded-2xl border border-[#ef4444]/45 p-5 shadow-[0_24px_60px_rgba(127,29,29,0.5)]">
            <FiligreeCorners tone="gold" size="sm" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#ef4444]/50 bg-[#991b1b]/35 text-[#fecaca]">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold tracking-wider text-[#fca5a5] uppercase">
                    {activeOwlLetter.sender}
                  </p>
                  <h2 className="font-display cinema-gold-title text-base font-bold sm:text-lg">
                    {activeOwlLetter.title}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveOwlLetter(null)}
                aria-label="Закрыть алое письмо"
                className="cinema-btn-obsidian flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#9eb1cf]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3.5 rounded-xl border border-[#e6b85c]/25 bg-[#091229]/75 p-3.5 text-sm leading-relaxed text-[#fef3c7]">
              {activeOwlLetter.body}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  handleReplayVoice(
                    activeOwlLetter.speechText,
                    activeOwlLetter.persona,
                  )
                }
                className="cinema-btn-obsidian inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-[#f3d082]"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Прочесть вслух</span>
              </button>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#facc15]">
                  Очки: {storyProgress.housePoints}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveOwlLetter(null)}
                  className="cinema-btn-gold inline-flex min-h-[38px] items-center rounded-xl px-4 py-2 text-xs font-bold"
                >
                  Сложить письмо
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Portal Entry Screen */}
      {questState.phase === 'portal' && (
        <PortalScreen
          config={questState.config}
          isHatSpeaking={voiceSnap.isSpeaking && activePersona === 'hat'}
          onSpeakHat={handleSpeakPortalHat}
          onUnlockPortal={handleUnlockPortal}
          onOpenWorkshop={() => setWorkshopOpen(true)}
        />
      )}

      {/* Cafe Mobile QR Surprise Mode (?after=minsk) */}
      {questState.phase === 'cafe_minsk' && (
        <Suspense fallback={null}>
          <CafeMinskView
            startPassword={questState.config.startPassword}
            localTestVideoUrl={localTestVideoUrl}
            onReplayVoice={handleReplayVoice}
            onUnlockSound={handleCafeUnlockSound}
            onProceedToPortal={handleReturnTitle}
            onBackHome={handleReturnTitle}
          />
        </Suspense>
      )}

      {/* Top HUD (Playing & Victory) */}
      {questState.phase !== 'portal' && questState.phase !== 'cafe_minsk' && (
        <ObservatoryHUD
          questState={questState}
          muted={muted}
          voiceEnabled={voiceSnap.enabled}
          isSpeaking={voiceSnap.isSpeaking || voiceSnap.isLoading}
          onReplayVoice={handleReplayVoice}
          onJumpToStage={handleJumpToStage}
          onToggleCameraFocus={handleToggleCameraFocus}
          onToggleVoice={handleToggleVoice}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onRestart={handleRestart}
        />
      )}

      {/* Guided Stages 1-3 (Camera Verification + Text Finale) & Guardians Victory */}
      {questState.phase !== 'portal' && questState.phase !== 'cafe_minsk' && (
        <ObservatoryStagePanel
          questState={questState}
          onReplayVoice={handleReplayVoice}
          onRevealWireHint={handleRevealWireHint}
          onStageVerified={handleStageVerified}
          onProceedNextStage={handleProceedNextStage}
          onAwakenPatronus={handleAwakenPatronus}
          onRestart={handleRestart}
          onReturnTitle={handleReturnTitle}
          onCameraReadyChange={setCameraReady}
          onCameraProcessingChange={setCameraProcessing}
          peekGrabberRef={peekGrabberRef}
          onSpellAttempt={handleSpellAttempt}
          onFinaleVideoPlayingChange={handleFinaleVideoPlayingChange}
          onFinaleDiplomaOpen={handleFinaleDiplomaOpen}
          vaultCutsceneActive={vaultCutsceneActive}
        />
      )}

      {/* Parent Workshop Modal (PIN-locked from Portal Screen) */}
      {workshopOpen && (
        <Suspense fallback={null}>
          <ParentWorkshopModal
            open={workshopOpen}
            onClose={() => setWorkshopOpen(false)}
            config={questState.config}
            onSaveConfig={handleSaveConfig}
            localTestVideoUrl={localTestVideoUrl}
            onSetLocalTestVideoUrl={setLocalTestVideoUrl}
            onPreviewCafeScene={handleEnterCafePreview}
            onOpenLiveMonitor={() =>
              setMonitorMode({ active: true, initialPin: '934' })
            }
          />
        </Suspense>
      )}

      {/* Pause Modal */}
      {questState.paused && (
        <Suspense fallback={null}>
          <PauseModal
            paused={questState.paused}
            onResume={handleTogglePause}
            onRestart={handleRestart}
            onReturnTitle={handleReturnTitle}
          />
        </Suspense>
      )}

      <OfflineIndicator />
    </main>
  );
}
