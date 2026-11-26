import type { PatronusAnimal, VisionStage } from '../game/chapter2Data';

export type VoicePersona = 'narrator' | 'hat' | 'owl' | 'portrait' | 'pigman';

export interface VisionCheckResult {
  passed: boolean;
  reactionText: string;
  hintText: string;
}

export interface HatVideoStatus {
  exists: boolean;
  url: string;
  sizeBytes?: number;
  updatedAt?: string;
}

export type SpellKind = 'patronus';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 42000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const payload = (await response.json().catch(() => ({}))) as T & {
      error?: string;
    };
    if (!response.ok) {
      const serverMsg = (payload.error ?? '').trim();
      const isCleanRussian =
        serverMsg.length > 0 &&
        /[а-яА-ЯёЁ]{3,}/.test(serverMsg) &&
        !/[{}<>]/.test(serverMsg);
      throw new Error(
        isCleanRussian
          ? serverMsg
          : 'Магическое Око чихнуло от летучего пороха и прилегло вздремнуть. Попробуйте ещё раз или достаньте колдофото из мантии.',
      );
    }
    return payload;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'Сова с ответом заблудилась в Запретном лесу. Попробуйте щёлкнуть Оком ещё раз!',
      );
    }
    if (err instanceof Error) {
      const msg = err.message.trim();
      if (/[а-яА-ЯёЁ]{3,}/.test(msg) && !/[{}<>]/.test(msg)) {
        throw err;
      }
    }
    throw new Error(
      'Не удалось связаться с Магическим Оком. Попробуйте ещё раз или введите код родителей.',
    );
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchTtsAudio(
  text: string,
  persona: VoicePersona = 'narrator',
): Promise<{ audioBase64: string; mimeType: string }> {
  return postJson('/api/tts', { text, persona });
}

export async function checkVisionStage(params: {
  imageBase64: string;
  mimeType: string;
  stage: VisionStage;
  patronusAnimal: PatronusAnimal;
  attempt: number;
}): Promise<VisionCheckResult> {
  return postJson('/api/ai/vision-check', params);
}

export async function fetchObservatoryRiddle(params: {
  cacheNumber: 1 | 2 | 3 | 4;
  locationNote: string;
  patronusAnimal: PatronusAnimal;
}): Promise<{ riddleText: string }> {
  return postJson('/api/ai/chapter2-riddle', params);
}

export async function fetchHatVideoStatus(): Promise<HatVideoStatus> {
  const response = await fetch('/api/media/hat-video/status');
  const payload = (await response.json().catch(() => ({}))) as HatVideoStatus;
  if (!response.ok) {
    return { exists: false, url: '/media/hat-minsk.mp4' };
  }
  return payload;
}

export async function uploadHatVideo(
  file: File,
): Promise<{ ok: boolean; url: string; sizeBytes: number }> {
  const response = await fetch('/api/media/hat-video', {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'video/mp4',
    },
    body: file,
  });
  const payload = (await response.json().catch(() => ({}))) as {
    ok?: boolean;
    url?: string;
    sizeBytes?: number;
    error?: string;
  };
  if (!response.ok || !payload.ok || !payload.url) {
    throw new Error(payload.error || 'Не удалось загрузить видео на сервер.');
  }
  return {
    ok: true,
    url: payload.url,
    sizeBytes: payload.sizeBytes ?? file.size,
  };
}

export async function deleteHatVideo(): Promise<void> {
  const response = await fetch('/api/media/hat-video', { method: 'DELETE' });
  if (!response.ok) {
    throw new Error('Не удалось удалить видео с сервера.');
  }
}

/**
 * Tolerant spell text matcher for typed incantations.
 */
export function matchSpellText(
  rawInput: string,
  expected: SpellKind[] = ['patronus'],
): SpellKind | null {
  const normalized = rawInput
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return null;

  const patterns: Record<SpellKind, RegExp[]> = {
    patronus: [
      /экспекто/,
      /патронум/,
      /патронус/,
      /\bexpecto\b/,
      /\bpatronum\b/,
      /\bpatronus\b/,
    ],
  };

  for (const kind of expected) {
    if (patterns[kind].some((re) => re.test(normalized))) {
      return kind;
    }
  }
  return null;
}
