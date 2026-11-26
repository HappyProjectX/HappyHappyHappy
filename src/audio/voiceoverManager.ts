import { fetchTtsAudio, type VoicePersona } from '../services/aiClient';
import { magicAudio } from './magicAudio';

export interface VoiceoverSnapshot {
  enabled: boolean;
  isSpeaking: boolean;
  isLoading: boolean;
  lastError: string | null;
}

class VoiceoverManager {
  private urlCache = new Map<string, string>();
  private inflightFetches = new Map<string, Promise<string>>();
  private activeAudio: HTMLAudioElement | null = null;
  private activeResolve: ((completed: boolean) => void) | null = null;
  private activeToken = 0;
  private enabled = true;
  private muted = false;
  private paused = false;
  private isSpeaking = false;
  private isLoading = false;
  private lastError: string | null = null;
  private listeners = new Set<(snap: VoiceoverSnapshot) => void>();

  private notify() {
    const snap: VoiceoverSnapshot = {
      enabled: this.enabled,
      isSpeaking: this.isSpeaking,
      isLoading: this.isLoading,
      lastError: this.lastError,
    };
    this.listeners.forEach((cb) => cb(snap));
  }

  public subscribe(listener: (snap: VoiceoverSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener({
      enabled: this.enabled,
      isSpeaking: this.isSpeaking,
      isLoading: this.isLoading,
      lastError: this.lastError,
    });
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.stop();
    } else {
      this.notify();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stop();
    }
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) {
      this.stop();
    }
  }

  public stop() {
    this.activeToken++;
    if (this.activeAudio) {
      this.activeAudio.onended = null;
      this.activeAudio.onerror = null;
      this.activeAudio.pause();
      this.activeAudio.currentTime = 0;
      this.activeAudio = null;
    }
    if (this.activeResolve) {
      const resolve = this.activeResolve;
      this.activeResolve = null;
      resolve(false);
    }
    this.isSpeaking = false;
    this.isLoading = false;
    magicAudio.setDucking(false);
    this.notify();
  }

  private async getOrFetchUrl(
    text: string,
    persona: VoicePersona,
  ): Promise<string> {
    const trimmed = text.trim();
    const key = `${persona}:${trimmed}`;
    const cached = this.urlCache.get(key);
    if (cached) return cached;

    const inflight = this.inflightFetches.get(key);
    if (inflight) return inflight;

    const promise = (async () => {
      const { audioBase64, mimeType } = await fetchTtsAudio(trimmed, persona);
      const byteCharacters = atob(audioBase64);
      const byteNumbers = new Uint8Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const blob = new Blob([byteNumbers], { type: mimeType || 'audio/wav' });
      const url = URL.createObjectURL(blob);
      if (this.urlCache.size >= 60) {
        const firstKey = this.urlCache.keys().next().value;
        if (firstKey) {
          const oldUrl = this.urlCache.get(firstKey);
          if (oldUrl) URL.revokeObjectURL(oldUrl);
          this.urlCache.delete(firstKey);
        }
      }
      this.urlCache.set(key, url);
      return url;
    })();

    this.inflightFetches.set(key, promise);
    try {
      return await promise;
    } finally {
      this.inflightFetches.delete(key);
    }
  }

  public prefetch(text: string, persona: VoicePersona = 'narrator') {
    if (!this.enabled || !text.trim() || typeof window === 'undefined') return;
    void this.getOrFetchUrl(text, persona).catch(() => {});
  }

  public async speak(
    text: string,
    persona: VoicePersona = 'narrator',
    options?: { force?: boolean },
  ): Promise<boolean> {
    const trimmed = text.trim();
    if (!trimmed || typeof window === 'undefined') return false;
    if (this.muted || this.paused) return false;
    if (!this.enabled && !options?.force) return false;

    this.stop();
    const token = this.activeToken;
    this.isLoading = true;
    this.lastError = null;
    this.notify();

    try {
      const objectUrl = await this.getOrFetchUrl(trimmed, persona);
      if (token !== this.activeToken || this.muted || this.paused) {
        return false;
      }

      const audio = new Audio(objectUrl);
      audio.volume = 1.0;
      this.activeAudio = audio;
      this.isLoading = false;
      this.isSpeaking = true;
      magicAudio.setDucking(true);
      this.notify();

      return await new Promise<boolean>((resolve) => {
        this.activeResolve = resolve;
        const finish = (completed: boolean) => {
          if (token === this.activeToken) {
            this.isSpeaking = false;
            this.activeAudio = null;
            this.activeResolve = null;
            magicAudio.setDucking(false);
            this.notify();
          }
          resolve(completed);
        };

        audio.onended = () => finish(true);
        audio.onerror = () => finish(false);
        void audio.play().catch((err) => {
          if (token === this.activeToken) {
            this.lastError =
              err instanceof Error
                ? err.message
                : 'Браузер заблокировал воспроизведение речи.';
          }
          finish(false);
        });
      });
    } catch (err) {
      if (token === this.activeToken) {
        this.isLoading = false;
        this.isSpeaking = false;
        magicAudio.setDucking(false);
        this.lastError =
          err instanceof Error
            ? err.message
            : 'Не удалось загрузить голосовую озвучку.';
        this.notify();
      }
      return false;
    }
  }
}

export const voiceoverManager = new VoiceoverManager();
