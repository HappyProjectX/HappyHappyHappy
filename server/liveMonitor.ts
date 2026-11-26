import fs from 'fs';
import type { IncomingMessage } from 'http';
import type { Server as HttpServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PERSISTENCE_DIR = path.resolve(__dirname, '..', 'data');
const PERSISTENCE_FILE = path.join(PERSISTENCE_DIR, 'quest-progress.json');

export type LiveQuestPhase =
  | 'cafe_minsk'
  | 'portal'
  | 'cache1'
  | 'cache2'
  | 'cache3'
  | 'victory';

export type LiveVisionStage =
  | 'metal_puzzle'
  | 'painted_casket'
  | 'assembled_puzzle';

export type LiveVoicePersona = 'narrator' | 'hat' | 'owl' | 'portrait' | 'pigman';

export interface PersistedQuestProgress {
  version: 1;
  phase: LiveQuestPhase;
  elapsedSeconds: number;
  wireHintLevel: 0 | 1 | 2;
  cache1Verified: boolean;
  cache2Verified: boolean;
  puzzleVerified: boolean;
  qualityMode: 'auto' | 'balance' | 'cinema';
  cameraFocus: 'hall' | 'room';
  potionPaletteIndex: number;
  patronusAnimal: 'fox' | 'owl';
  updatedAt: string;
}

interface DiskPersistencePayload {
  progress: PersistedQuestProgress | null;
  resetAt: string | null;
}

const VALID_DISK_PHASES: ReadonlyArray<LiveQuestPhase> = [
  'cafe_minsk',
  'portal',
  'cache1',
  'cache2',
  'cache3',
  'victory',
];

function sanitizeDiskProgress(raw: unknown): PersistedQuestProgress | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.phase !== 'string' ||
    !VALID_DISK_PHASES.includes(obj.phase as LiveQuestPhase)
  ) {
    return null;
  }
  const hintRaw = Number(obj.wireHintLevel);
  const wireHintLevel: 0 | 1 | 2 = hintRaw >= 2 ? 2 : hintRaw >= 1 ? 1 : 0;
  const qualityMode =
    obj.qualityMode === 'balance' || obj.qualityMode === 'cinema'
      ? obj.qualityMode
      : 'auto';
  const cameraFocus = obj.cameraFocus === 'room' ? 'room' : 'hall';
  const rawPalette = Number(obj.potionPaletteIndex);
  const potionPaletteIndex = Number.isFinite(rawPalette)
    ? ((Math.floor(rawPalette) % 4) + 4) % 4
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
    phase: obj.phase as LiveQuestPhase,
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

export interface LiveQuestSnapshot {
  phase: LiveQuestPhase;
  elapsedSeconds: number;
  wireHintLevel: number;
  cache1Verified: boolean;
  cache2Verified: boolean;
  puzzleVerified: boolean;
  paused: boolean;
  cameraReady: boolean;
  patronusAnimal: 'fox' | 'owl';
  updatedAt: string;
}

export interface LiveEventItem {
  id: string;
  timestamp: string;
  kind:
    | 'presence'
    | 'stage'
    | 'input'
    | 'hint'
    | 'photo'
    | 'parent'
    | 'victory';
  title: string;
  detail?: string;
  passed?: boolean;
}

export interface LivePhotoRecord {
  id: string;
  timestamp: string;
  stage: LiveVisionStage;
  attempt: number;
  passed: boolean;
  reactionText: string;
  hintText: string;
  imageDataUrl: string;
}

export interface LivePeekFrame {
  id: string;
  timestamp: string;
  cameraReady: boolean;
  imageDataUrl: string | null;
  note?: string;
}

export interface LiveMonitorState {
  kidsOnline: boolean;
  kidsCount: number;
  parentsCount: number;
  lastKidsSeenAt: string | null;
  quest: LiveQuestSnapshot;
  events: LiveEventItem[];
  photos: LivePhotoRecord[];
  peekFrame: LivePeekFrame | null;
}

export type ParentToKidsCommand =
  | {
      type: 'command:approve_stage';
      id: string;
      stage: LiveVisionStage;
      message?: string;
    }
  | {
      type: 'command:speak';
      id: string;
      text: string;
      persona: LiveVoicePersona;
    }
  | {
      type: 'command:peek_camera';
      id: string;
    };

const PARENT_PIN = '934';
const MAX_EVENTS = 50;
const MAX_PHOTOS = 12;

let seqCounter = 0;
function nextId(prefix: string): string {
  seqCounter += 1;
  return `${prefix}_${Date.now()}_${seqCounter}`;
}

const STAGE_TITLES_RU: Record<LiveVisionStage, string> = {
  metal_puzzle: 'Этап 1 · Стальные головоломки',
  painted_casket: 'Этап 2 · Шкатулка-хамелеон',
  assembled_puzzle: 'Этап 3 · Деревянный пазл (Сова)',
};

const PHASE_TITLES_RU: Record<LiveQuestPhase, string> = {
  cafe_minsk: 'Сцена в кафе (QR)',
  portal: 'Портал · Шляпа и вход',
  cache1: 'Тайник №1 · Головоломки',
  cache2: 'Тайник №2 · Шкатулка',
  cache3: 'Тайник №3 · Пазл и Патронус',
  victory: 'Финал · Шалость удалась!',
};

class LiveMonitorHub {
  private kidsSockets = new Set<WebSocket>();
  private parentSockets = new Set<WebSocket>();

  private lastKidsSeenAt: string | null = null;

  private quest: LiveQuestSnapshot = {
    phase: 'portal',
    elapsedSeconds: 0,
    wireHintLevel: 0,
    cache1Verified: false,
    cache2Verified: false,
    puzzleVerified: false,
    paused: false,
    cameraReady: false,
    patronusAnimal: 'owl',
    updatedAt: new Date().toISOString(),
  };

  private events: LiveEventItem[] = [];
  private photos: LivePhotoRecord[] = [];
  private peekFrame: LivePeekFrame | null = null;
  private persistedProgress: PersistedQuestProgress | null = null;
  private resetAt: string | null = null;
  private lastDiskWriteMs = 0;

  constructor() {
    this.hydrateFromDisk();
  }

  private hydrateFromDisk(): void {
    try {
      if (!fs.existsSync(PERSISTENCE_FILE)) return;
      const raw = fs.readFileSync(PERSISTENCE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DiskPersistencePayload>;
      const valid = sanitizeDiskProgress(parsed?.progress);
      this.resetAt = typeof parsed?.resetAt === 'string' ? parsed.resetAt : null;
      if (valid) {
        this.persistedProgress = valid;
        this.quest = {
          phase: valid.phase,
          elapsedSeconds: valid.elapsedSeconds,
          wireHintLevel: valid.wireHintLevel,
          cache1Verified: valid.cache1Verified,
          cache2Verified: valid.cache2Verified,
          puzzleVerified: valid.puzzleVerified,
          paused: false,
          cameraReady: false,
          patronusAnimal: valid.patronusAnimal,
          updatedAt: valid.updatedAt,
        };
      }
    } catch {
      // Ignore corrupt persistence file on startup
    }
  }

  private writeDiskSnapshot(): void {
    try {
      fs.mkdirSync(PERSISTENCE_DIR, { recursive: true });
      const tmp = `${PERSISTENCE_FILE}.tmp`;
      const payload: DiskPersistencePayload = {
        progress: this.persistedProgress,
        resetAt: this.resetAt,
      };
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmp, PERSISTENCE_FILE);
      this.lastDiskWriteMs = Date.now();
    } catch {
      // Ignore disk persistence errors without disrupting runtime
    }
  }

  getPersistedProgress(): DiskPersistencePayload {
    return {
      progress: this.persistedProgress ? { ...this.persistedProgress } : null,
      resetAt: this.resetAt,
    };
  }

  savePersistedProgress(rawSnapshot: unknown): PersistedQuestProgress | null {
    const clean = sanitizeDiskProgress(rawSnapshot);
    if (!clean) return null;
    this.persistedProgress = clean;
    this.updateKidsQuestState({
      phase: clean.phase,
      elapsedSeconds: clean.elapsedSeconds,
      wireHintLevel: clean.wireHintLevel,
      cache1Verified: clean.cache1Verified,
      cache2Verified: clean.cache2Verified,
      puzzleVerified: clean.puzzleVerified,
      patronusAnimal: clean.patronusAnimal,
    });
    this.writeDiskSnapshot();
    return { ...clean };
  }

  clearPersistedProgress(rawSnapshot?: unknown): DiskPersistencePayload {
    const clean = sanitizeDiskProgress(rawSnapshot);
    this.resetAt = new Date().toISOString();
    this.persistedProgress = clean;
    if (clean) {
      this.updateKidsQuestState({
        phase: clean.phase,
        elapsedSeconds: clean.elapsedSeconds,
        wireHintLevel: clean.wireHintLevel,
        cache1Verified: clean.cache1Verified,
        cache2Verified: clean.cache2Verified,
        puzzleVerified: clean.puzzleVerified,
        patronusAnimal: clean.patronusAnimal,
      });
    }
    this.writeDiskSnapshot();
    return this.getPersistedProgress();
  }

  getState(): LiveMonitorState {
    return {
      kidsOnline: this.kidsSockets.size > 0,
      kidsCount: this.kidsSockets.size,
      parentsCount: this.parentSockets.size,
      lastKidsSeenAt: this.lastKidsSeenAt,
      quest: { ...this.quest },
      events: [...this.events],
      photos: [...this.photos],
      peekFrame: this.peekFrame ? { ...this.peekFrame } : null,
    };
  }

  isValidPin(pin: string | null | undefined): boolean {
    return (pin ?? '').trim() === PARENT_PIN;
  }

  private sendJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  private broadcastToParents(payload: unknown): void {
    const serialized = JSON.stringify(payload);
    for (const ws of this.parentSockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(serialized);
      }
    }
  }

  private broadcastToKids(payload: ParentToKidsCommand): boolean {
    const serialized = JSON.stringify(payload);
    let delivered = false;
    for (const ws of this.kidsSockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(serialized);
        delivered = true;
      }
    }
    return delivered;
  }

  private pushEvent(item: Omit<LiveEventItem, 'id' | 'timestamp'>): LiveEventItem {
    const full: LiveEventItem = {
      id: nextId('evt'),
      timestamp: new Date().toISOString(),
      ...item,
    };
    this.events.unshift(full);
    if (this.events.length > MAX_EVENTS) {
      this.events.length = MAX_EVENTS;
    }
    this.broadcastToParents({ type: 'event:added', event: full });
    return full;
  }

  private broadcastPresence(): void {
    this.broadcastToParents({
      type: 'presence:update',
      kidsOnline: this.kidsSockets.size > 0,
      kidsCount: this.kidsSockets.size,
      parentsCount: this.parentSockets.size,
      lastKidsSeenAt: this.lastKidsSeenAt,
    });
  }

  recordVisionPhotoCheck(params: {
    stage: LiveVisionStage;
    attempt: number;
    passed: boolean;
    reactionText: string;
    hintText: string;
    imageBase64: string;
    mimeType: string;
  }): void {
    const clean = params.imageBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const dataUrl = `data:${params.mimeType || 'image/jpeg'};base64,${clean}`;
    const record: LivePhotoRecord = {
      id: nextId('photo'),
      timestamp: new Date().toISOString(),
      stage: params.stage,
      attempt: params.attempt,
      passed: params.passed,
      reactionText: params.reactionText,
      hintText: params.hintText,
      imageDataUrl: dataUrl,
    };
    this.photos.unshift(record);
    if (this.photos.length > MAX_PHOTOS) {
      this.photos.length = MAX_PHOTOS;
    }
    this.broadcastToParents({ type: 'photo:added', photo: record });

    this.pushEvent({
      kind: 'photo',
      title: `${STAGE_TITLES_RU[params.stage]} — ${params.passed ? 'Засчитано!' : `Попытка №${params.attempt} (не засчитано)`}`,
      detail: params.reactionText,
      passed: params.passed,
    });
  }

  updateKidsQuestState(partial: Partial<LiveQuestSnapshot>): void {
    const prevPhase = this.quest.phase;
    const prevHint = this.quest.wireHintLevel;
    this.lastKidsSeenAt = new Date().toISOString();
    this.quest = {
      ...this.quest,
      ...partial,
      updatedAt: this.lastKidsSeenAt,
    };
    this.broadcastToParents({
      type: 'quest:update',
      quest: this.quest,
      lastKidsSeenAt: this.lastKidsSeenAt,
    });

    if (partial.phase && partial.phase !== prevPhase) {
      this.pushEvent({
        kind: partial.phase === 'victory' ? 'victory' : 'stage',
        title: `Переход: ${PHASE_TITLES_RU[partial.phase] ?? partial.phase}`,
      });
    }
    if (
      typeof partial.wireHintLevel === 'number' &&
      partial.wireHintLevel > prevHint
    ) {
      this.pushEvent({
        kind: 'hint',
        title: `Открыли подсказку Букли (уровень ${partial.wireHintLevel})`,
      });
    }

    // Keep disk progress in sync with live WebSocket state updates (throttled to <=1 write/2s on timer ticks)
    const phaseChanged = Boolean(partial.phase && partial.phase !== prevPhase);
    const flagsChanged =
      partial.cache1Verified !== undefined ||
      partial.cache2Verified !== undefined ||
      partial.puzzleVerified !== undefined ||
      partial.wireHintLevel !== undefined;
    if (phaseChanged || flagsChanged || Date.now() - this.lastDiskWriteMs > 4000) {
      this.persistedProgress = {
        version: 1,
        phase: this.quest.phase,
        elapsedSeconds: this.quest.elapsedSeconds,
        wireHintLevel:
          this.quest.wireHintLevel >= 2
            ? 2
            : this.quest.wireHintLevel >= 1
              ? 1
              : 0,
        cache1Verified: this.quest.cache1Verified,
        cache2Verified: this.quest.cache2Verified,
        puzzleVerified: this.quest.puzzleVerified,
        qualityMode: this.persistedProgress?.qualityMode ?? 'auto',
        cameraFocus: this.persistedProgress?.cameraFocus ?? 'hall',
        potionPaletteIndex: this.persistedProgress?.potionPaletteIndex ?? 0,
        patronusAnimal: this.quest.patronusAnimal,
        updatedAt: this.quest.updatedAt,
      };
      this.writeDiskSnapshot();
    }
  }

  recordKidsActivity(
    kind: LiveEventItem['kind'],
    title: string,
    detail?: string,
    passed?: boolean,
  ): void {
    this.lastKidsSeenAt = new Date().toISOString();
    this.pushEvent({ kind, title, detail, passed });
  }

  recordPeekFrame(frame: {
    cameraReady: boolean;
    imageDataUrl: string | null;
    note?: string;
  }): void {
    this.peekFrame = {
      id: nextId('peek'),
      timestamp: new Date().toISOString(),
      cameraReady: frame.cameraReady,
      imageDataUrl: frame.imageDataUrl,
      note: frame.note,
    };
    this.broadcastToParents({ type: 'peek:updated', peekFrame: this.peekFrame });
  }

  issueApproveStage(stage: LiveVisionStage, message?: string): {
    delivered: boolean;
  } {
    const cmd: ParentToKidsCommand = {
      type: 'command:approve_stage',
      id: nextId('cmd'),
      stage,
      message: message?.trim() || undefined,
    };
    const delivered = this.broadcastToKids(cmd);
    this.pushEvent({
      kind: 'parent',
      title: `Родитель удалённо засчитал: ${STAGE_TITLES_RU[stage]}`,
      detail: delivered
        ? 'Команда мгновенно отправлена на ноутбук девочек.'
        : 'Ноутбук девочек сейчас не в сети.',
      passed: delivered,
    });
    return { delivered };
  }

  issueSpeak(text: string, persona: LiveVoicePersona): { delivered: boolean } {
    const cleanText = text.trim().slice(0, 350);
    if (!cleanText) return { delivered: false };
    const cmd: ParentToKidsCommand = {
      type: 'command:speak',
      id: nextId('cmd'),
      text: cleanText,
      persona,
    };
    const delivered = this.broadcastToKids(cmd);
    const speaker =
      persona === 'hat'
        ? 'Старая Шляпа'
        : persona === 'portrait'
          ? 'Говорящий портрет'
          : persona === 'owl'
            ? 'Сова Букля'
            : 'Рассказчик';
    this.pushEvent({
      kind: 'parent',
      title: `Голос от родителя (${speaker})`,
      detail: cleanText,
      passed: delivered,
    });
    return { delivered };
  }

  issuePeekRequest(): { delivered: boolean } {
    const cmd: ParentToKidsCommand = {
      type: 'command:peek_camera',
      id: nextId('cmd'),
    };
    const delivered = this.broadcastToKids(cmd);
    if (!delivered) {
      this.recordPeekFrame({
        cameraReady: false,
        imageDataUrl: null,
        note: 'Ноутбук девочек сейчас не подключён к квесту.',
      });
    }
    return { delivered };
  }

  clearHistory(): void {
    this.events = [];
    this.photos = [];
    this.peekFrame = null;
    this.broadcastToParents({ type: 'init', state: this.getState() });
  }

  attach(server: HttpServer): void {
    const wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (req: IncomingMessage, socket, head) => {
      try {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (url.pathname !== '/ws/live') {
          return;
        }
        const role = url.searchParams.get('role');
        const pin = url.searchParams.get('pin');
        if (role === 'parent' && !this.isValidPin(pin)) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      } catch {
        socket.destroy();
      }
    });

    wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const role = url.searchParams.get('role') === 'parent' ? 'parent' : 'kids';

      if (role === 'parent') {
        this.parentSockets.add(ws);
        this.sendJson(ws, { type: 'init', state: this.getState() });
        this.broadcastPresence();
      } else {
        const wasOffline = this.kidsSockets.size === 0;
        this.kidsSockets.add(ws);
        this.lastKidsSeenAt = new Date().toISOString();
        this.broadcastPresence();
        if (wasOffline) {
          this.pushEvent({
            kind: 'presence',
            title: 'Ноутбук девочек подключился к квесту',
          });
        }
      }

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
          if (role === 'kids') {
            this.handleKidsMessage(msg);
          } else {
            this.handleParentMessage(msg);
          }
        } catch {
          // Ignore malformed JSON frames
        }
      });

      ws.on('close', () => {
        if (role === 'parent') {
          this.parentSockets.delete(ws);
          this.broadcastPresence();
        } else {
          this.kidsSockets.delete(ws);
          this.broadcastPresence();
          if (this.kidsSockets.size === 0) {
            this.pushEvent({
              kind: 'presence',
              title: 'Ноутбук девочек отключился или обновил страницу',
            });
          }
        }
      });
    });

    // Lightweight ping keepalive to prevent mobile proxy idle disconnects
    const interval = setInterval(() => {
      for (const ws of [...this.kidsSockets, ...this.parentSockets]) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.ping();
        }
      }
    }, 25000);
    interval.unref?.();
  }

  private handleKidsMessage(msg: Record<string, unknown>): void {
    const type = msg.type;
    if (type === 'kids:state' && typeof msg.quest === 'object' && msg.quest) {
      this.updateKidsQuestState(msg.quest as Partial<LiveQuestSnapshot>);
    } else if (type === 'kids:activity') {
      const kind = (msg.kind as LiveEventItem['kind']) ?? 'input';
      const title = typeof msg.title === 'string' ? msg.title.slice(0, 180) : '';
      const detail =
        typeof msg.detail === 'string' ? msg.detail.slice(0, 300) : undefined;
      const passed = typeof msg.passed === 'boolean' ? msg.passed : undefined;
      if (title) {
        this.recordKidsActivity(kind, title, detail, passed);
      }
    } else if (type === 'kids:peek_response') {
      this.recordPeekFrame({
        cameraReady: Boolean(msg.cameraReady),
        imageDataUrl:
          typeof msg.imageDataUrl === 'string' ? msg.imageDataUrl : null,
        note: typeof msg.note === 'string' ? msg.note : undefined,
      });
    }
  }

  private handleParentMessage(msg: Record<string, unknown>): void {
    const type = msg.type;
    if (type === 'parent:approve_stage') {
      const stage = msg.stage as LiveVisionStage;
      if (
        stage === 'metal_puzzle' ||
        stage === 'painted_casket' ||
        stage === 'assembled_puzzle'
      ) {
        this.issueApproveStage(
          stage,
          typeof msg.message === 'string' ? msg.message : undefined,
        );
      }
    } else if (type === 'parent:speak') {
      const text = typeof msg.text === 'string' ? msg.text : '';
      const persona: LiveVoicePersona =
        msg.persona === 'hat' ||
        msg.persona === 'owl' ||
        msg.persona === 'portrait' ||
        msg.persona === 'pigman'
          ? msg.persona
          : 'owl';
      this.issueSpeak(text, persona);
    } else if (type === 'parent:request_peek') {
      this.issuePeekRequest();
    } else if (type === 'parent:clear_history') {
      this.clearHistory();
    }
  }
}

export const liveMonitorHub = new LiveMonitorHub();
