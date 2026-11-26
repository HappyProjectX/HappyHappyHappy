import {
  DEFAULT_CHAPTER2_CONFIG,
  PARENT_BYPASS_CODE,
  POTION_PALETTES,
  normalizeSecretCode,
  type CameraFocus,
  type Chapter2Config,
  type PatronusAnimal,
  type QualityMode,
  type VisionStage,
} from './chapter2Data';

export type GamePhase =
  | 'portal'
  | 'cafe_minsk'
  | 'cache1'
  | 'cache2'
  | 'cache3'
  | 'victory';

export type BodyState = 'title' | 'playing' | 'paused' | 'gameover';

export interface QuestState {
  phase: GamePhase;
  paused: boolean;
  qualityMode: QualityMode;
  cameraFocus: CameraFocus;
  potionPaletteIndex: number;
  elapsedSeconds: number;
  config: Chapter2Config;
  wireHintLevel: 0 | 1 | 2;
  cache1Verified: boolean;
  cache2Verified: boolean;
  puzzleVerified: boolean;
}

export interface QuestProgressSnapshot {
  version: 1;
  phase: GamePhase;
  elapsedSeconds: number;
  wireHintLevel: 0 | 1 | 2;
  cache1Verified: boolean;
  cache2Verified: boolean;
  puzzleVerified: boolean;
  qualityMode: QualityMode;
  cameraFocus: CameraFocus;
  potionPaletteIndex: number;
  patronusAnimal: PatronusAnimal;
  updatedAt: string;
}

const VALID_PHASES: ReadonlyArray<GamePhase> = [
  'cafe_minsk',
  'portal',
  'cache1',
  'cache2',
  'cache3',
  'victory',
];

export function isValidGamePhase(value: unknown): value is GamePhase {
  return typeof value === 'string' && VALID_PHASES.includes(value as GamePhase);
}

export function getPhaseProgressRank(phase: GamePhase): number {
  switch (phase) {
    case 'cafe_minsk':
      return 0;
    case 'portal':
      return 1;
    case 'cache1':
      return 2;
    case 'cache2':
      return 3;
    case 'cache3':
      return 4;
    case 'victory':
      return 5;
  }
}

export function createInitialQuestState(
  config?: Chapter2Config,
  initialPhase: GamePhase = 'portal',
): QuestState {
  return {
    phase: initialPhase,
    paused: false,
    qualityMode: 'balance',
    cameraFocus: 'hall',
    potionPaletteIndex: 0,
    elapsedSeconds: 0,
    config: config ? { ...config } : { ...DEFAULT_CHAPTER2_CONFIG },
    wireHintLevel: 0,
    cache1Verified: false,
    cache2Verified: false,
    puzzleVerified: false,
  };
}

export function getBodyState(state: QuestState): BodyState {
  if (state.phase === 'portal' || state.phase === 'cafe_minsk') return 'title';
  if (state.phase === 'victory') return 'gameover';
  if (state.paused) return 'paused';
  return 'playing';
}

export function verifyPortalPassword(
  enteredPassword: string,
  expectedPassword: string,
): boolean {
  const normEntered = normalizeSecretCode(enteredPassword);
  if (!normEntered) return false;
  const normExpected = normalizeSecretCode(expectedPassword);
  if (
    normEntered === normExpected ||
    normEntered === normalizeSecretCode(PARENT_BYPASS_CODE)
  ) {
    return true;
  }
  // Allow both Cyrillic «ЛЮМОС» and Latin «LUMOS» when default password is active
  if (normExpected === 'ЛЮМОС' && normEntered === 'LUMOS') {
    return true;
  }
  return false;
}

export type PlayableStageNumber = 1 | 2 | 3;
export type PlayableStagePhase = 'cache1' | 'cache2' | 'cache3';

export function stageNumberToPhase(
  stage: PlayableStageNumber,
): PlayableStagePhase {
  if (stage === 2) return 'cache2';
  if (stage === 3) return 'cache3';
  return 'cache1';
}

export function createQuestStateAtStage(
  config: Chapter2Config,
  stage: PlayableStageNumber,
  options?: {
    qualityMode?: QualityMode;
    cameraFocus?: CameraFocus;
    potionPaletteIndex?: number;
  },
): QuestState {
  const base = createInitialQuestState(config, stageNumberToPhase(stage));
  return {
    ...base,
    qualityMode: options?.qualityMode ?? base.qualityMode,
    cameraFocus: options?.cameraFocus ?? base.cameraFocus,
    potionPaletteIndex: options?.potionPaletteIndex ?? base.potionPaletteIndex,
    cache1Verified: stage >= 2,
    cache2Verified: stage >= 3,
    puzzleVerified: false,
  };
}

export function jumpToStage(
  state: QuestState,
  targetStage: PlayableStageNumber,
): QuestState {
  return {
    ...state,
    phase: stageNumberToPhase(targetStage),
    paused: false,
    cache1Verified: targetStage >= 2,
    cache2Verified: targetStage >= 3,
    puzzleVerified: false,
  };
}

export function unlockPortal(
  state: QuestState,
  enteredPassword: string,
  startStage: PlayableStageNumber = 1,
): { nextState: QuestState; unlocked: boolean } {
  if (!verifyPortalPassword(enteredPassword, state.config.startPassword)) {
    return { nextState: state, unlocked: false };
  }
  return {
    unlocked: true,
    nextState: createQuestStateAtStage(state.config, startStage, {
      qualityMode: state.qualityMode,
      cameraFocus: state.cameraFocus,
      potionPaletteIndex: state.potionPaletteIndex,
    }),
  };
}

export function revealWirePuzzleHint(state: QuestState): QuestState {
  if (state.paused || state.phase !== 'cache1') {
    return state;
  }
  const nextLevel: 0 | 1 | 2 = state.wireHintLevel === 0 ? 1 : 2;
  return {
    ...state,
    wireHintLevel: nextLevel,
  };
}

export function markStageVerified(
  state: QuestState,
  stage: VisionStage,
): QuestState {
  if (state.paused) return state;
  if (stage === 'metal_puzzle' && state.phase === 'cache1') {
    return { ...state, cache1Verified: true };
  }
  if (stage === 'painted_casket' && state.phase === 'cache2') {
    return { ...state, cache2Verified: true };
  }
  if (stage === 'assembled_puzzle' && state.phase === 'cache3') {
    return { ...state, puzzleVerified: true };
  }
  return state;
}

export function proceedToNextStage(state: QuestState): QuestState {
  if (state.paused) return state;
  if (state.phase === 'cache1' && state.cache1Verified) {
    return { ...state, phase: 'cache2' };
  }
  if (state.phase === 'cache2' && state.cache2Verified) {
    return { ...state, phase: 'cache3' };
  }
  return state;
}

export function awakenPatronusFinale(state: QuestState): QuestState {
  if (state.paused || state.phase !== 'cache3' || !state.puzzleVerified) {
    return state;
  }
  return {
    ...state,
    phase: 'victory',
    cameraFocus: 'hall',
  };
}

export function enterCafeMinskMode(state: QuestState): QuestState {
  return {
    ...state,
    phase: 'cafe_minsk',
    paused: false,
  };
}

export function returnToPortal(state: QuestState): QuestState {
  return {
    ...createInitialQuestState(state.config, 'portal'),
    qualityMode: state.qualityMode,
    potionPaletteIndex: state.potionPaletteIndex,
  };
}

export function restartQuest(state: QuestState): QuestState {
  return {
    ...createInitialQuestState(state.config, 'cache1'),
    qualityMode: state.qualityMode,
    potionPaletteIndex: state.potionPaletteIndex,
  };
}

export function togglePause(state: QuestState, force?: boolean): QuestState {
  if (
    state.phase === 'portal' ||
    state.phase === 'victory' ||
    state.phase === 'cafe_minsk'
  ) {
    return state;
  }
  const nextPaused = force !== undefined ? force : !state.paused;
  return {
    ...state,
    paused: nextPaused,
  };
}

export function setQualityMode(
  state: QuestState,
  qualityMode: QualityMode,
): QuestState {
  return {
    ...state,
    qualityMode,
  };
}

export function setCameraFocus(
  state: QuestState,
  cameraFocus: CameraFocus,
): QuestState {
  return {
    ...state,
    cameraFocus,
  };
}

export function cyclePotionPalette(state: QuestState): QuestState {
  return {
    ...state,
    potionPaletteIndex:
      (state.potionPaletteIndex + 1) % POTION_PALETTES.length,
  };
}

export function setConfig(
  state: QuestState,
  config: Chapter2Config,
): QuestState {
  return {
    ...state,
    config: { ...config },
  };
}

export function toProgressSnapshot(
  state: QuestState,
  updatedAt = new Date().toISOString(),
): QuestProgressSnapshot {
  return {
    version: 1,
    phase: state.phase,
    elapsedSeconds: Math.max(0, Math.floor(state.elapsedSeconds)),
    wireHintLevel: state.wireHintLevel,
    cache1Verified: state.cache1Verified,
    cache2Verified: state.cache2Verified,
    puzzleVerified: state.puzzleVerified,
    qualityMode: state.qualityMode,
    cameraFocus: state.cameraFocus,
    potionPaletteIndex:
      Math.max(0, Math.floor(state.potionPaletteIndex)) % POTION_PALETTES.length,
    patronusAnimal: state.config.patronusAnimal,
    updatedAt,
  };
}

export function sanitizeProgressSnapshot(
  raw: unknown,
): QuestProgressSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!isValidGamePhase(obj.phase)) return null;

  const hintRaw = Number(obj.wireHintLevel);
  const wireHintLevel: 0 | 1 | 2 =
    hintRaw >= 2 ? 2 : hintRaw >= 1 ? 1 : 0;

  const qualityMode: QualityMode = 'balance';

  const cameraFocus: CameraFocus = obj.cameraFocus === 'room' ? 'room' : 'hall';

  const rawPalette = Number(obj.potionPaletteIndex);
  const potionPaletteIndex = Number.isFinite(rawPalette)
    ? ((Math.floor(rawPalette) % POTION_PALETTES.length) +
        POTION_PALETTES.length) %
      POTION_PALETTES.length
    : 0;

  const elapsedSeconds = Number.isFinite(Number(obj.elapsedSeconds))
    ? Math.max(0, Math.floor(Number(obj.elapsedSeconds)))
    : 0;

  const updatedAt =
    typeof obj.updatedAt === 'string' && !Number.isNaN(Date.parse(obj.updatedAt))
      ? obj.updatedAt
      : new Date().toISOString();

  return {
    version: 1,
    phase: obj.phase,
    elapsedSeconds,
    wireHintLevel,
    cache1Verified: Boolean(obj.cache1Verified),
    cache2Verified: Boolean(obj.cache2Verified),
    puzzleVerified: Boolean(obj.puzzleVerified),
    qualityMode,
    cameraFocus,
    potionPaletteIndex,
    patronusAnimal: obj.patronusAnimal === 'fox' ? 'fox' : 'owl',
    updatedAt,
  };
}

export function applyProgressSnapshot(
  baseState: QuestState,
  snapshot: QuestProgressSnapshot,
): QuestState {
  return {
    ...baseState,
    phase: snapshot.phase,
    paused: false,
    elapsedSeconds: snapshot.elapsedSeconds,
    wireHintLevel: snapshot.wireHintLevel,
    cache1Verified: snapshot.cache1Verified,
    cache2Verified: snapshot.cache2Verified,
    puzzleVerified: snapshot.puzzleVerified,
    qualityMode: snapshot.qualityMode,
    cameraFocus: snapshot.cameraFocus,
    potionPaletteIndex: snapshot.potionPaletteIndex,
    config: {
      ...baseState.config,
      patronusAnimal: snapshot.patronusAnimal,
    },
  };
}

function scoreSnapshotProgress(snap: QuestProgressSnapshot): number {
  const rank = getPhaseProgressRank(snap.phase);
  const checks =
    (snap.cache1Verified ? 4 : 0) +
    (snap.cache2Verified ? 4 : 0) +
    (snap.puzzleVerified ? 4 : 0) +
    snap.wireHintLevel;
  return rank * 100 + checks;
}

export function pickMoreProgressedSnapshot(
  localSnap: QuestProgressSnapshot | null,
  serverSnap: QuestProgressSnapshot | null,
  serverResetAt?: string | null,
): QuestProgressSnapshot | null {
  if (!localSnap && !serverSnap) return null;

  // If the server recorded an explicit restart/reset more recently than the
  // browser snapshot was saved, discard the stale browser snapshot.
  if (localSnap && serverResetAt) {
    const resetMs = Date.parse(serverResetAt);
    const localMs = Date.parse(localSnap.updatedAt);
    if (!Number.isNaN(resetMs) && !Number.isNaN(localMs) && resetMs > localMs) {
      return serverSnap;
    }
  }

  if (!localSnap) return serverSnap;
  if (!serverSnap) return localSnap;

  const localScore = scoreSnapshotProgress(localSnap);
  const serverScore = scoreSnapshotProgress(serverSnap);
  if (localScore !== serverScore) {
    return localScore > serverScore ? localSnap : serverSnap;
  }

  const localMs = Date.parse(localSnap.updatedAt) || 0;
  const serverMs = Date.parse(serverSnap.updatedAt) || 0;
  if (localMs !== serverMs) {
    return localMs > serverMs ? localSnap : serverSnap;
  }
  return localSnap.elapsedSeconds >= serverSnap.elapsedSeconds
    ? localSnap
    : serverSnap;
}

export function formatElapsedTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
