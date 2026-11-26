import type { PatronusAnimal, VisionStage } from '../game/chapter2Data';
import type { GamePhase } from '../game/rules';
import type { VoicePersona } from './aiClient';

export interface LiveQuestSnapshot {
  phase: GamePhase;
  elapsedSeconds: number;
  wireHintLevel: number;
  cache1Verified: boolean;
  cache2Verified: boolean;
  puzzleVerified: boolean;
  paused: boolean;
  cameraReady: boolean;
  patronusAnimal: PatronusAnimal;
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
  stage: VisionStage;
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

export type ParentCommand =
  | {
      type: 'command:approve_stage';
      id: string;
      stage: VisionStage;
      message?: string;
    }
  | {
      type: 'command:speak';
      id: string;
      text: string;
      persona: VoicePersona;
    }
  | {
      type: 'command:peek_camera';
      id: string;
    };

function buildWsUrl(role: 'kids' | 'parent', pin?: string): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams({ role });
  if (pin) params.set('pin', pin);
  return `${proto}//${window.location.host}/ws/live?${params.toString()}`;
}

/**
 * Kids-side background WebSocket bridge.
 * Completely silent and resilient: if offline, the quest continues unaffected.
 */
export class KidsLiveBridge {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private closed = false;
  private retryDelay = 1200;
  private lastQuest: Partial<LiveQuestSnapshot> | null = null;
  private handledCommandIds = new Set<string>();
  private onCommand: (cmd: ParentCommand) => void;

  constructor(onCommand: (cmd: ParentCommand) => void) {
    this.onCommand = onCommand;
    this.connect();
  }

  private connect(): void {
    if (this.closed || typeof window === 'undefined') return;
    try {
      const ws = new WebSocket(buildWsUrl('kids'));
      this.ws = ws;

      ws.onopen = () => {
        this.retryDelay = 1200;
        if (this.lastQuest) {
          this.send({ type: 'kids:state', quest: this.lastQuest });
        }
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as ParentCommand;
          if (!msg || typeof msg !== 'object' || !msg.id) return;
          if (this.handledCommandIds.has(msg.id)) return;
          this.handledCommandIds.add(msg.id);
          if (this.handledCommandIds.size > 100) {
            const first = this.handledCommandIds.values().next().value;
            if (first) this.handledCommandIds.delete(first);
          }
          this.onCommand(msg);
        } catch {
          // Ignore invalid payloads
        }
      };

      ws.onclose = () => {
        if (this.closed) return;
        this.reconnectTimer = window.setTimeout(() => {
          this.retryDelay = Math.min(8000, Math.round(this.retryDelay * 1.5));
          this.connect();
        }, this.retryDelay);
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      // Ignore WS init failures
    }
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  publishState(quest: Partial<LiveQuestSnapshot>): void {
    this.lastQuest = { ...(this.lastQuest ?? {}), ...quest };
    this.send({ type: 'kids:state', quest });
  }

  publishActivity(
    kind: LiveEventItem['kind'],
    title: string,
    detail?: string,
    passed?: boolean,
  ): void {
    this.send({ type: 'kids:activity', kind, title, detail, passed });
  }

  publishPeekResponse(payload: {
    cameraReady: boolean;
    imageDataUrl: string | null;
    note?: string;
  }): void {
    this.send({ type: 'kids:peek_response', ...payload });
  }

  dispose(): void {
    this.closed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}

export interface ParentLiveCallbacks {
  onState: (state: LiveMonitorState) => void;
  onConnectionChange: (connected: boolean) => void;
  onAuthError: () => void;
}

/**
 * Parent-side real-time WebSocket observer & remote controller.
 */
export class ParentLiveClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private closed = false;
  private retryDelay = 1200;
  private pin: string;
  private callbacks: ParentLiveCallbacks;
  private state: LiveMonitorState | null = null;

  constructor(pin: string, callbacks: ParentLiveCallbacks) {
    this.pin = pin;
    this.callbacks = callbacks;
    void this.fetchInitialSnapshot();
    this.connect();
  }

  private async fetchInitialSnapshot(): Promise<void> {
    try {
      const res = await fetch(
        `/api/live/state?pin=${encodeURIComponent(this.pin)}`,
      );
      if (res.status === 401) {
        this.callbacks.onAuthError();
        this.dispose();
        return;
      }
      if (res.ok) {
        const snapshot = (await res.json()) as LiveMonitorState;
        this.state = snapshot;
        this.callbacks.onState(snapshot);
      }
    } catch {
      // WebSocket connect will retry
    }
  }

  private connect(): void {
    if (this.closed || typeof window === 'undefined') return;
    try {
      const ws = new WebSocket(buildWsUrl('parent', this.pin));
      this.ws = ws;

      ws.onopen = () => {
        this.retryDelay = 1200;
        this.callbacks.onConnectionChange(true);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as Record<string, unknown>;
          this.applyServerMessage(msg);
        } catch {
          // Ignore invalid payloads
        }
      };

      ws.onclose = () => {
        this.callbacks.onConnectionChange(false);
        if (this.closed) return;
        this.reconnectTimer = window.setTimeout(() => {
          this.retryDelay = Math.min(7000, Math.round(this.retryDelay * 1.5));
          this.connect();
        }, this.retryDelay);
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      this.callbacks.onConnectionChange(false);
    }
  }

  private applyServerMessage(msg: Record<string, unknown>): void {
    const type = msg.type;
    if (type === 'init' && msg.state) {
      this.state = msg.state as LiveMonitorState;
      this.callbacks.onState(this.state);
      return;
    }
    if (!this.state) return;

    if (type === 'presence:update') {
      this.state = {
        ...this.state,
        kidsOnline: Boolean(msg.kidsOnline),
        kidsCount: Number(msg.kidsCount) || 0,
        parentsCount: Number(msg.parentsCount) || 0,
        lastKidsSeenAt:
          typeof msg.lastKidsSeenAt === 'string'
            ? msg.lastKidsSeenAt
            : this.state.lastKidsSeenAt,
      };
    } else if (type === 'quest:update' && msg.quest) {
      this.state = {
        ...this.state,
        quest: msg.quest as LiveQuestSnapshot,
        lastKidsSeenAt:
          typeof msg.lastKidsSeenAt === 'string'
            ? msg.lastKidsSeenAt
            : this.state.lastKidsSeenAt,
      };
    } else if (type === 'event:added' && msg.event) {
      const ev = msg.event as LiveEventItem;
      if (this.state.events.some((item) => item.id === ev.id)) return;
      this.state = {
        ...this.state,
        events: [ev, ...this.state.events].slice(0, 50),
      };
    } else if (type === 'photo:added' && msg.photo) {
      const ph = msg.photo as LivePhotoRecord;
      if (this.state.photos.some((item) => item.id === ph.id)) return;
      this.state = {
        ...this.state,
        photos: [ph, ...this.state.photos].slice(0, 12),
      };
    } else if (type === 'peek:updated' && msg.peekFrame) {
      this.state = {
        ...this.state,
        peekFrame: msg.peekFrame as LivePeekFrame,
      };
    } else {
      return;
    }

    this.callbacks.onState(this.state);
  }

  private send(payload: unknown): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  async approveStage(stage: VisionStage, message?: string): Promise<void> {
    if (!this.send({ type: 'parent:approve_stage', stage, message })) {
      await fetch('/api/live/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pin: this.pin,
          action: 'approve_stage',
          stage,
          message,
        }),
      });
    }
  }

  async sendVoice(text: string, persona: VoicePersona): Promise<void> {
    if (!this.send({ type: 'parent:speak', text, persona })) {
      await fetch('/api/live/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pin: this.pin,
          action: 'speak',
          text,
          persona,
        }),
      });
    }
  }

  async requestPeek(): Promise<void> {
    if (!this.send({ type: 'parent:request_peek' })) {
      await fetch('/api/live/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pin: this.pin,
          action: 'request_peek',
        }),
      });
    }
  }

  async clearHistory(): Promise<void> {
    if (!this.send({ type: 'parent:clear_history' })) {
      await fetch('/api/live/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pin: this.pin,
          action: 'clear_history',
        }),
      });
    }
  }

  dispose(): void {
    this.closed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}
