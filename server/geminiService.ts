import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export type VoicePersona = 'narrator' | 'hat' | 'owl' | 'portrait' | 'pigman';

export class GeminiConfigError extends Error {
  status: number;

  constructor(message: string, status = 503) {
    super(message);
    this.name = 'GeminiConfigError';
    this.status = status;
  }
}

function sanitizeRussianText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`~#<>{}[\]|\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasCyrillicText(text: string): boolean {
  return /[а-яА-ЯёЁ]{2,}/.test(text);
}

function parseJsonSafe<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  const jsonSlice =
    start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  return JSON.parse(jsonSlice) as T;
}

let sharedClient: GoogleGenAI | null = null;

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const status = (err as { status?: number })?.status;
      const isTransient =
        status === 503 ||
        status === 429 ||
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 450 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiConfigError(
      'Ключ GEMINI_API_KEY не настроен на сервере. Добавьте его в Settings > Secrets.',
      503,
    );
  }
  if (!sharedClient) {
    sharedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return sharedClient;
}

const HOUSE_NAMES_RU: Record<string, string> = {
  gryffindor: 'Гриффиндор',
  ravenclaw: 'Когтевран',
  hufflepuff: 'Пуффендуй',
  slytherin: 'Слизерин',
};

// Server-side LRU cache and in-flight deduplication for generated WAV speech clips
const ttsCache = new Map<string, string>();
const inflightTts = new Map<string, Promise<{ audioBase64: string; mimeType: string }>>();
const MAX_TTS_CACHE = 80;

function getCachedTts(key: string): string | undefined {
  const existing = ttsCache.get(key);
  if (!existing) return undefined;
  ttsCache.delete(key);
  ttsCache.set(key, existing);
  return existing;
}

function setCachedTts(key: string, value: string): void {
  if (ttsCache.size >= MAX_TTS_CACHE) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) {
      ttsCache.delete(oldestKey);
    }
  }
  ttsCache.set(key, value);
}

export async function generateSpeechWav(
  rawText: string,
  persona: VoicePersona = 'narrator',
): Promise<{ audioBase64: string; mimeType: string }> {
  const text = rawText.trim().slice(0, 750);
  if (!text) {
    throw new GeminiConfigError('Текст для озвучки не может быть пустым.', 400);
  }

  const cacheKey = `${persona}:${text}`;
  const cached = getCachedTts(cacheKey);
  if (cached) {
    return { audioBase64: cached, mimeType: 'audio/wav' };
  }

  const existingInflight = inflightTts.get(cacheKey);
  if (existingInflight) {
    return existingInflight;
  }

  const job = (async () => {
    const ai = getAiClient();

    const personaConfig: Record<
      VoicePersona,
      {
        model: string;
        fallbackModel?: string;
        voiceName: string;
        style: string;
      }
    > = {
      narrator: {
        model: 'gemini-3.8-flash-lite-tts',
        voiceName: 'Kore',
        style:
          'Тёплый, волшебный, выразительный голос русского сказочника для двух сестёр, чёткая дикция, живые интонации без спешки',
      },
      hat: {
        model: 'gemini-3.8-flash-tts',
        fallbackModel: 'gemini-3.8-flash-lite-tts',
        voiceName: 'Charon',
        style:
          'Пожилой, глубокий, хрипловатый и очень мудрый старческий голос древней волшебной Распределительной шляпы, которой больше тысячи лет. Говорит неспешно, низким грудным мужским баритоном с лёгкой возрастной хрипотцой, величественно, тепло и загадочно на чистом русском языке, как старый волшебник из Хогвартса.',
      },
      owl: {
        model: 'gemini-3.8-flash-lite-tts',
        voiceName: 'Zephyr',
        style:
          'Лёгкий, звонкий, нежный и радостный сказочный голос посланницы совы Букли на русском языке, словно шепчет добрый секрет',
      },
      portrait: {
        model: 'gemini-3.8-flash-tts',
        fallbackModel: 'gemini-3.8-flash-lite-tts',
        voiceName: 'Orus',
        style:
          'Выразительный, благородный, чуть театральный и добродушный голос ожившего портрета волшебника сэра Финеаса в Выручай-комнате Хогвартса на чистом русском языке, с живой мимической интонацией и дружелюбным юмором.',
      },
      pigman: {
        model: 'gemini-3.8-flash-tts',
        fallbackModel: 'gemini-3.8-flash-lite-tts',
        voiceName: 'Fenrir',
        style:
          'Колоритный, низкий, хрипловато-ворчливый, но в глубине души очень добродушный и смешной сказочный голос Свиньи-стража у Гоблинских ворот на чистом русском языке — говорит с важной стражнической гордостью, лёгким юмором и живыми эмоциями.',
      },
    };

    const cfg = personaConfig[persona] ?? personaConfig.narrator;

    const callTtsModel = (modelName: string) =>
      ai.models.generateContent({
        model: modelName,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style: cfg.style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: cfg.voiceName },
            },
          },
        },
      });

    let response;
    try {
      response = await withRetry(() => callTtsModel(cfg.model), 1);
    } catch (err) {
      if (!cfg.fallbackModel) throw err;
      response = await withRetry(() => callTtsModel(cfg.fallbackModel!), 1);
    }

    const audioPart = response.candidates?.[0]?.content?.parts?.find(
      (p) => p.inlineData?.data,
    );
    const audioBase64 = audioPart?.inlineData?.data;
    if (!audioBase64) {
      throw new Error('Не удалось сгенерировать аудиопоток озвучки.');
    }

    setCachedTts(cacheKey, audioBase64);
    return { audioBase64, mimeType: 'audio/wav' };
  })();

  inflightTts.set(cacheKey, job);
  try {
    return await job;
  } finally {
    inflightTts.delete(cacheKey);
  }
}

export async function generateTrialHint(params: {
  question: string;
  standardHint: string;
  sisterLabel: string;
  wrongAttemptCount: number;
}): Promise<{ hintText: string }> {
  const ai = getAiClient();
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Вопрос квеста: "${params.question}".
Чей ход: ${params.sisterLabel}.
Обычная подсказка: "${params.standardHint}".
Количество неверных попыток: ${params.wrongAttemptCount}.
Придумай новую короткую тёплую подсказку от лица белой совы Букли (1-2 предложения), понятную ребёнку, чтобы мягко навести на правильный ответ, не называя его прямо в лоб.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Ты — добрая волшебная сова Букля в семейном квесте по миру Гарри Поттера для двух сестёр, Миланы и Насти. Пиши по-русски, тепло, сказочно и очень понятно для детей. Никогда не упоминай возраст девочек и не используй эмодзи.',
      },
    }),
  );

  const hintText = (response.text ?? '').trim();
  if (!hintText) {
    throw new Error('Пустой ответ при создании подсказки.');
  }
  return { hintText };
}

export interface HatInterviewQuestion {
  id: string;
  prompt: string;
  options: {
    label: string;
    house: 'gryffindor' | 'ravenclaw' | 'hufflepuff' | 'slytherin';
  }[];
}

export async function generateHatInterview(): Promise<{
  questions: HatInterviewQuestion[];
}> {
  const ai = getAiClient();
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents:
        'Создай ровно 2 коротких сказочных вопроса Распределительной шляпы для сестёр Миланы и Насти, с 4 короткими вариантами ответа (по одному на каждый факультет: gryffindor, ravenclaw, hufflepuff, slytherin).',
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Ты — Распределительная шляпа Хогвартса. Создавай добрые, сказочные ситуации без страшных тем, понятные детям. Язык — русский, без эмодзи и без упоминания возраста.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  prompt: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        house: { type: Type.STRING },
                      },
                      required: ['label', 'house'],
                    },
                  },
                },
                required: ['id', 'prompt', 'options'],
              },
            },
          },
          required: ['questions'],
        },
      },
    }),
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    questions?: HatInterviewQuestion[];
  };
  if (!parsed.questions || parsed.questions.length === 0) {
    throw new Error('Шляпа не смогла сформулировать вопросы интервью.');
  }

  const validHouses = new Set([
    'gryffindor',
    'ravenclaw',
    'hufflepuff',
    'slytherin',
  ]);

  const normalized = parsed.questions.slice(0, 2).map((q, idx) => ({
    id: q.id || `hat_q_${idx + 1}`,
    prompt: q.prompt,
    options: (q.options || []).slice(0, 4).map((o, oIdx) => ({
      label: o.label,
      house: (validHouses.has(o.house)
        ? o.house
        : (['gryffindor', 'ravenclaw', 'hufflepuff', 'slytherin'][oIdx] as
            | 'gryffindor'
            | 'ravenclaw'
            | 'hufflepuff'
            | 'slytherin')),
    })),
  }));

  return { questions: normalized };
}

export async function generateHatVerdict(params: {
  milanaHouse: string;
  nastyaHouse: string;
  correctCount: number;
  attemptsCount: number;
  interviewChoices?: string[];
}): Promise<{ verdictText: string }> {
  const ai = getAiClient();
  const milanaName = HOUSE_NAMES_RU[params.milanaHouse] ?? params.milanaHouse;
  const nastyaName = HOUSE_NAMES_RU[params.nastyaHouse] ?? params.nastyaHouse;
  const choicesLine =
    params.interviewChoices && params.interviewChoices.length > 0
      ? `На мини-интервью Шляпы девочки выбрали: ${params.interviewChoices.join('; ')}.`
      : '';

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Сестры Милана и Настя прошли ${params.correctCount} испытаний за ${params.attemptsCount} попыток.
Факультет Миланы: ${milanaName}.
Факультет Насти: ${nastyaName}.
${choicesLine}
Произнеси короткую, торжественную и тёплую речь Распределительной шляпы (2-3 предложения), которая объясняет, почему эти факультеты идеально подходят Милане и Насте и благословляет их на заклинание «Люмос!».`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Ты — мудрая и добродушная Распределительная шляпа Хогвартса. Говори живо, театрально и тепло по-русски. Не упоминай возраст девочек и не ставь эмодзи.',
      },
    }),
  );

  const verdictText = (response.text ?? '').trim();
  if (!verdictText) {
    throw new Error('Не удалось получить вердикт Шляпы.');
  }
  return { verdictText };
}

export async function recognizeVoiceSpell(params: {
  audioBase64: string;
  mimeType: string;
}): Promise<{ transcript: string }> {
  const ai = getAiClient();
  const cleanBase64 = params.audioBase64.replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanBase64) {
    throw new GeminiConfigError('Аудиозапись не содержит данных.', 400);
  }

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType || 'audio/webm',
              data: cleanBase64,
            },
          },
          {
            text: 'Transcribe the spoken Russian or Harry Potter spell phrase accurately in plain text without punctuation.',
          },
        ],
      },
    }),
  );

  const transcript = (response.text ?? '').trim();
  return { transcript };
}

export async function generateParentRiddle(params: {
  locationNote: string;
}): Promise<{ riddleText: string }> {
  const note = params.locationNote.trim();
  if (!note) {
    throw new GeminiConfigError('Напишите место тайника для превращения в загадку.', 400);
  }
  const ai = getAiClient();

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Родители спрятали бумажное письмо и кулоны в доме: "${note}".
Преврати это указание в красивую, тёплую и понятную для детей рифмованную или сказочную загадку от совы Букли (2-4 короткие строчки). Важно: место тайника должно легко угадываться ребёнком из текста!`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Ты — белая сова Букля. Сочиняй короткие добрые подсказки-загадки для Миланы и Насти на русском языке, сохраняя точный ориентир места в доме. Без эмодзи и без упоминания возраста.',
      },
    }),
  );

  const riddleText = (response.text ?? '').trim();
  if (!riddleText) {
    throw new Error('Не удалось сочинить загадку.');
  }
  return { riddleText };
}

export async function generateVictoryWish(params: {
  milanaHouse: string;
  nastyaHouse: string;
  correctCount: number;
  attemptsCount: number;
}): Promise<{ wishText: string }> {
  const ai = getAiClient();
  const milanaName = HOUSE_NAMES_RU[params.milanaHouse] ?? params.milanaHouse;
  const nastyaName = HOUSE_NAMES_RU[params.nastyaHouse] ?? params.nastyaHouse;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Милана (${milanaName}) и Настя (${nastyaName}) успешно завершили весь 3D-квест Хогвартса (${params.correctCount} испытаний за ${params.attemptsCount} попыток) и открыли свой главный сюрприз — два VIP-билета на выставку «Вселенная Гарри Поттера» в Минске!
Напиши короткое сияющее поздравление и волшебное пожелание от Хогвартса (2 предложения) перед их семейным путешествием на выставку в Минск.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Ты — праздничный голос Большого зала Хогвартса. Пиши тепло, ярко и торжественно по-русски для сестёр Миланы и Насти. Без эмодзи и без указания возраста.',
      },
    }),
  );

  const wishText = (response.text ?? '').trim();
  if (!wishText) {
    throw new Error('Не удалось составить финальное поздравление.');
  }
  return { wishText };
}

export type VisionStage = 'metal_puzzle' | 'painted_casket' | 'assembled_puzzle';
export type PatronusAnimal = 'fox' | 'owl';

export interface VisionCheckResult {
  passed: boolean;
  reactionText: string;
  hintText: string;
}

export async function verifyQuestObjectPhoto(params: {
  imageBase64: string;
  mimeType: string;
  stage: VisionStage;
  patronusAnimal: PatronusAnimal;
  attempt: number;
}): Promise<VisionCheckResult> {
  const cleanBase64 = params.imageBase64
    .replace(/^data:[^;]+;base64,/, '')
    .trim();
  if (!cleanBase64 || cleanBase64.length < 64) {
    throw new GeminiConfigError('Изображение не получено. Сделайте снимок ещё раз.', 400);
  }

  const normalizedMime = ['image/jpeg', 'image/png', 'image/webp'].includes(
    params.mimeType,
  )
    ? params.mimeType
    : 'image/jpeg';

  const ai = getAiClient();
  const patronusLabel = params.patronusAnimal === 'owl' ? 'Сова' : 'Лиса';

  const stageRules: Record<VisionStage, string> = {
    metal_puzzle: `Этап 1 — «Две металлические головоломки».
Что нужно увидеть на снимке: расцеплённые металлические проволочные детали (кольца, скобы, изогнутые прутья — минимум 2 отдельные части), лежащие порознь на столе, листе бумаги или в руках.
Как не ошибиться (баланс точности):
- ЗАСЧИТАТЬ (passed: true), если: на фото чётко видны минимум 2 отдельные металлические части, которые НЕ продеты друг в друга и физически разъединены (между ними есть пространство или они лежат/держатся отдельно). Не требуй обязательного белого листа — подойдёт любой стол или ладонь, и не придирайся к лёгким бликам металла.
- НЕ ЗАСЧИТЫВАТЬ (passed: false), если: на фото вообще нет металлических деталей (пустой стол, лицо, руки без металла, посторонние предметы), либо детали явно продеты друг в друга и сцеплены в единый неразъединённый замок.
При passed: true: коротко и тепло похвали Милану и Настю (1-2 предложения), отметив расцеплённые детали в кадре, и открой путь к Тайнику №2.
При passed: false: доброжелательно подскажи, что именно видно не так (детали ещё сцеплены или металл плохо виден в тени) и попроси разложить их чуть дальше друг от друга при хорошем свете.`,

    painted_casket: `Этап 2 — «Раскрашенная шкатулка-хамелеон».
Что нужно увидеть на снимке: гипсовую шкатулку или коробочку с крышкой, на которой видна детская роспись красками (цветные мазки, узоры, тонировка, перламутровый или хамелеон-перелив на крышке или боках).
Как не ошибиться (баланс точности):
- ЗАСЧИТАТЬ (passed: true), если: на гипсовой шкатулке различим любой цветной пигмент, узор, мазки кистью или перламутровое/радужное сияние краски-хамелеона (даже нежное пастельное покрытие или раскрашенная только верхняя крышка — при комнатном свете хамелеон-краски часто выглядят нежными и светлыми!).
- НЕ ЗАСЧИТЫВАТЬ (passed: false), если: на фото вообще нет шкатулки (например, только баночки краски или рука), либо шкатулка абсолютно голая, матово-белая, без каких-либо следов краски и цветных мазков.
При passed: true: восхитись конкретными оттенками их росписи в кадре (1-2 предложения) и скажи, что чары сняты — пора открыть крышку шкатулки и достать тайные детали пазла!
При passed: false: мягко подскажи добавить немного краски-хамелеона на крышку или повернуть раскрашенную сторону шкатулки к свету.`,

    assembled_puzzle: `Этап 3 — «Собранный деревянный пазл (${patronusLabel})».
Что нужно увидеть на снимке: деревянный фигурный пазл с образом ${patronusLabel === 'Сова' ? 'совы' : 'лисы'}, собранный целиком, включая центральную часть.
Как не ошибиться (баланс точности):
- ЗАСЧИТАТЬ (passed: true), если: в кадре видна единая собранная фигура/картина пазла ${patronusLabel === 'Сова' ? 'совы' : 'лисы'}, центр заполнен деталями и внутри нет явной пустой дыры. Тонкие лазерные линии разреза между деревянными деталями — это нормальная текстура пазла, не считай их пустотами.
- НЕ ЗАСЧИТЫВАТЬ (passed: false), если: в кадре нет пазла, детали лежат разобранной кучкой рядом, или в центре фигуры заметно пустое незаполненное место без вложенных деталей.
При passed: true: торжественно возвести (1-2 предложения), что облик Патронуса (${patronusLabel}) полностью восстановлен и осталось произнести или ввести заклинание пробуждения!
При passed: false: ласково подскажи, что не все детали ещё на месте (или попроси снять пазл сверху при хорошем свете без сильных теней).`,
  };

  const attemptGuidance =
    params.attempt >= 2
      ? 'Это повторная попытка: будь по-прежнему честен насчёт пустого кадра или явно невыполненной работы, но если нужный предмет есть и работа в целом выполнена (а сомнения лишь из-за ракурса, блика или мягкого освещения), трактуй пограничный случай в пользу девочек (passed: true).'
      : 'Это первая проверка: внимательно оцени реальное состояние предмета на фото по критериям выше.';

  const runVisionModel = async (
    modelName: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite',
    thinkingLevel: ThinkingLevel,
  ) =>
    ai.models.generateContent({
      model: modelName,
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType: normalizedMime,
                data: cleanBase64,
              },
            },
            {
              text: `${stageRules[params.stage]}
Номер попытки: ${params.attempt}. ${attemptGuidance}
Ответь строго в JSON. Все текстовые поля напиши ТОЛЬКО на русском языке простыми понятными словами кириллицей, без латиницы, без спецсимволов и без эмодзи.`,
            },
          ],
        },
      ],
      config: {
        thinkingConfig: { thinkingLevel },
        systemInstruction:
          'Ты — Магическое Око Звёздной обсерватории, говорящее от лица совы Букли для сестёр Миланы и Насти. Сначала честно определи, что именно видно на фотографии, не придумывая того, чего нет в кадре, и не придираясь к обычному домашнему освещению. Пиши СТРОГО на русском языке (только кириллица), тепло, сказочно, коротко и понятно детям. Никогда не пиши по-английски, не вставляй непонятные символы, звёздочки, скобки кода, слова «камера», «нейросеть», «пиксели» или возраст девочек, и не используй эмодзи.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            observedDetails: {
              type: Type.STRING,
              description:
                'Краткое честное описание того, что видно на фото по сути задания (на русском языке, 1 короткое предложение)',
            },
            passed: {
              type: Type.BOOLEAN,
              description: 'true только если задание этапа действительно выполнено по критериям, иначе false',
            },
            reactionText: {
              type: Type.STRING,
              description:
                'Короткий тёплый ответ Букли на русском языке (1-2 предложения, только кириллица, без эмодзи и спецсимволов)',
            },
            hintText: {
              type: Type.STRING,
              description:
                'Понятная короткая подсказка на русском языке (1 предложение, только кириллица, без эмодзи и спецсимволов)',
            },
          },
          required: ['observedDetails', 'passed', 'reactionText', 'hintText'],
        },
      },
    });

  let response;
  try {
    response = await withRetry(
      () => runVisionModel('gemini-4-hydrogen', ThinkingLevel.LOW),
      1,
    );
  } catch {
    response = await withRetry(
      () => runVisionModel('gemini-3.1-flash-lite', ThinkingLevel.LOW),
      1,
    );
  }

  let parsed: Partial<VisionCheckResult>;
  try {
    parsed = parseJsonSafe<Partial<VisionCheckResult>>(response.text ?? '{}');
  } catch {
    const fallbackResponse = await runVisionModel(
      'gemini-3.1-flash-lite',
      ThinkingLevel.LOW,
    );
    parsed = parseJsonSafe<Partial<VisionCheckResult>>(
      fallbackResponse.text ?? '{}',
    );
  }

  const passed = Boolean(parsed.passed);
  const rawReaction = sanitizeRussianText(parsed.reactionText ?? '');
  const rawHint = sanitizeRussianText(parsed.hintText ?? '');

  const stageFallbackFail: Record<VisionStage, { reaction: string; hint: string }> = {
    metal_puzzle: {
      reaction:
        'Магическое Око пока не разглядело расцеплённые металлические детали.',
      hint: 'Разложите разъединённые части головоломки порознь на столе и покажите при хорошем освещении.',
    },
    painted_casket: {
      reaction:
        'Магическое Око пока не видит цветной росписи на шкатулке.',
      hint: 'Покажите раскрашенную крышку и бока шкатулки ближе к свету.',
    },
    assembled_puzzle: {
      reaction:
        'Магическое Око пока не видит полностью собранный образ Патронуса.',
      hint: 'Убедитесь, что все детали пазла встали на свои места, и покажите картину целиком сверху.',
    },
  };

  const reactionText = hasCyrillicText(rawReaction)
    ? rawReaction
    : passed
      ? 'Волшебно! Магическое Око подтверждает, что задание выполнено!'
      : stageFallbackFail[params.stage].reaction;

  const hintText = hasCyrillicText(rawHint)
    ? rawHint
    : passed
      ? 'Путь к следующему тайнику открыт!'
      : stageFallbackFail[params.stage].hint;

  return { passed, reactionText, hintText };
}

export async function generateChapter2CacheRiddle(params: {
  cacheNumber: 1 | 2 | 3 | 4;
  locationNote: string;
  patronusAnimal: PatronusAnimal;
}): Promise<{ riddleText: string }> {
  const note = params.locationNote.trim();
  if (!note) {
    throw new GeminiConfigError('Укажите место тайника, чтобы Букля составила загадку.', 400);
  }
  const ai = getAiClient();
  const patronusWord = params.patronusAnimal === 'owl' ? 'Сова' : 'Лиса';

  const stageContextMap: Record<1 | 2 | 3 | 4, string> = {
    1: 'Тайник №1 — свёрток с двумя металлическими головоломками (для разминки ума).',
    2: 'Тайник №2 — белая гипсовая шкатулка и краски-хамелеоны (внутри шкатулки спрятаны детали пазла).',
    3: `Тайник №3 — предсобранный деревянный фигурный пазл (${patronusWord}).`,
    4: 'Тайник №4 — финальный главный подарок Хранительницам!',
  };

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Этап квеста: ${stageContextMap[params.cacheNumber]}
Место тайника в доме: "${note}".
Сочини короткую, сказочную и лёгкую для понимания детьми подсказку-загадку от совы Букли (2-3 предложения) для Миланы и Насти. Из текста должно быть понятно, где искать, не называя место слишком сухо.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Ты — белая сова Букля. Сочиняй короткие добрые подсказки-загадки для сестёр Миланы и Насти на русском языке. Без эмодзи и без указания возраста.',
      },
    }),
  );

  const riddleText = (response.text ?? '').trim();
  if (!riddleText) {
    throw new Error('Не удалось сочинить подсказку.');
  }
  return { riddleText };
}
