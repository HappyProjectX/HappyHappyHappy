import {
  sanitizeProgressSnapshot,
  type QuestProgressSnapshot,
} from './rules';

export const CHAPTER2_PROGRESS_STORAGE_KEY = 'hogwarts_quest_ch2_progress_v1';

export interface ServerProgressPayload {
  progress: QuestProgressSnapshot | null;
  resetAt: string | null;
}

export function loadLocalQuestProgress(): QuestProgressSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CHAPTER2_PROGRESS_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeProgressSnapshot(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveLocalQuestProgress(snapshot: QuestProgressSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CHAPTER2_PROGRESS_STORAGE_KEY,
      JSON.stringify(snapshot),
    );
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export function clearLocalQuestProgress(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CHAPTER2_PROGRESS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function fetchServerQuestProgress(): Promise<ServerProgressPayload> {
  try {
    const res = await fetch('/api/quest/progress', {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return { progress: null, resetAt: null };
    const data = (await res.json()) as {
      progress?: unknown;
      resetAt?: unknown;
    };
    return {
      progress: sanitizeProgressSnapshot(data?.progress),
      resetAt: typeof data?.resetAt === 'string' ? data.resetAt : null,
    };
  } catch {
    return { progress: null, resetAt: null };
  }
}

export async function saveServerQuestProgress(
  snapshot: QuestProgressSnapshot,
): Promise<void> {
  try {
    await fetch('/api/quest/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
      keepalive: true,
    });
  } catch {
    // Silent resilience when temporarily offline
  }
}

export function sendBeaconQuestProgress(
  snapshot: QuestProgressSnapshot,
): void {
  if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') {
    return;
  }
  try {
    const blob = new Blob([JSON.stringify(snapshot)], {
      type: 'application/json',
    });
    navigator.sendBeacon('/api/quest/progress', blob);
  } catch {
    // Ignore beacon errors
  }
}

export async function clearServerQuestProgress(
  snapshot?: QuestProgressSnapshot,
): Promise<void> {
  try {
    await fetch('/api/quest/progress', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot ? { snapshot } : {}),
    });
  } catch {
    // Ignore network error on reset
  }
}
