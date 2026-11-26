import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  liveMonitorHub,
  type LiveVisionStage,
  type LiveVoicePersona,
} from './server/liveMonitor.ts';
import {
  GeminiConfigError,
  generateChapter2CacheRiddle,
  generateHatInterview,
  generateHatVerdict,
  generateParentRiddle,
  generateSpeechWav,
  generateTrialHint,
  generateVictoryWish,
  recognizeVoiceSpell,
  verifyQuestObjectPhoto,
  type PatronusAnimal,
  type VisionStage,
  type VoicePersona,
} from './server/geminiService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function getErrorStatusAndMessage(err: unknown): {
  status: number;
  message: string;
} {
  if (err instanceof GeminiConfigError) {
    return { status: err.status, message: err.message };
  }
  const anyErr = err as { status?: number; message?: string } | undefined;
  const rawMessage = anyErr?.message || 'Ошибка обращения к ИИ-сервису.';
  const status =
    typeof anyErr?.status === 'number' && anyErr.status >= 400
      ? anyErr.status
      : 500;

  console.error('[API Error]', status, rawMessage);

  if (
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('PERMISSION_DENIED') ||
    status === 403
  ) {
    return {
      status: status === 403 ? 403 : 400,
      message:
        'Проверьте GEMINI_API_KEY в панели Settings > Secrets — ключ отклонён или не выбран.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Магическое Око сейчас перегружено. Подождите несколько секунд и нажмите проверку ещё раз.',
    };
  }
  if (
    status === 503 ||
    rawMessage.includes('UNAVAILABLE') ||
    rawMessage.includes('high demand')
  ) {
    return {
      status: 503,
      message:
        'Сервис Магического Ока временно перегружен. Повторите попытку через пару секунд.',
    };
  }
  if (status === 404 || rawMessage.includes('NOT_FOUND')) {
    return {
      status: 502,
      message:
        'Сервис прорицания временно дремлет. Попробуйте ещё раз или нажмите «Достать колдофото из мантии».',
    };
  }
  if (
    rawMessage.includes('INVALID_ARGUMENT') ||
    rawMessage.includes('Unable to process input image')
  ) {
    return {
      status: 400,
      message:
        'Магическое Око не разглядело магию в тумане. Зажгите «Люмос» поярче и щёлкните ещё раз!',
    };
  }

  // Never pass raw English/JSON error stacks to the UI
  const looksTechnicalOrNonRussian =
    /[{}[\]]/.test(rawMessage) || !/[а-яА-ЯёЁ]{3,}/.test(rawMessage);
  if (looksTechnicalOrNonRussian) {
    return {
      status,
      message:
        'Волшебное Око не разглядело снимок. Щёлкните ещё раз или достаньте другое колдофото из мантии.',
    };
  }

  return { status, message: rawMessage };
}

async function startServer() {
  const app = express();
  const publicMediaDir = path.resolve(__dirname, 'public', 'media');
  const distMediaDir = path.resolve(__dirname, 'dist', 'media');
  const hatVideoFilename = 'hat-minsk.mp4';

  const defaultHatVideoUrl =
    '/assets/aistudio/video_2026-11-19_17-00-29_f732173e.mp4';
  const defaultHatVideoPublicPath = path.resolve(
    __dirname,
    'public',
    'assets',
    'aistudio',
    'video_2026-11-19_17-00-29_f732173e.mp4',
  );
  const defaultHatVideoDistPath = path.resolve(
    __dirname,
    'dist',
    'assets',
    'aistudio',
    'video_2026-11-19_17-00-29_f732173e.mp4',
  );

  const resolveHatVideoPath = (): { filePath: string; url: string } | null => {
    const publicPath = path.join(publicMediaDir, hatVideoFilename);
    if (fs.existsSync(publicPath)) {
      const stat = fs.statSync(publicPath);
      return {
        filePath: publicPath,
        url: `/media/${hatVideoFilename}?v=${Math.floor(stat.mtimeMs)}`,
      };
    }
    const distPath = path.join(distMediaDir, hatVideoFilename);
    if (fs.existsSync(distPath)) {
      const stat = fs.statSync(distPath);
      return {
        filePath: distPath,
        url: `/media/${hatVideoFilename}?v=${Math.floor(stat.mtimeMs)}`,
      };
    }
    if (fs.existsSync(defaultHatVideoPublicPath)) {
      return {
        filePath: defaultHatVideoPublicPath,
        url: defaultHatVideoUrl,
      };
    }
    if (fs.existsSync(defaultHatVideoDistPath)) {
      return {
        filePath: defaultHatVideoDistPath,
        url: defaultHatVideoUrl,
      };
    }
    return null;
  };

  // Serve uploaded/embedded media cleanly with Range support in both dev and prod
  app.use(
    '/media',
    express.static(publicMediaDir, {
      acceptRanges: true,
      maxAge: '10m',
    }),
  );
  if (fs.existsSync(distMediaDir)) {
    app.use(
      '/media',
      express.static(distMediaDir, {
        acceptRanges: true,
        maxAge: '10m',
      }),
    );
  }

  // Serve optimized 3D GLB/GLTF models with proper binary MIME type in dev and prod
  const publicModelsDir = path.resolve(__dirname, 'public', 'models');
  const distModelsDir = path.resolve(__dirname, 'dist', 'models');
  const setGlbHeaders = (res: express.Response, filePath: string) => {
    if (filePath.endsWith('.glb')) {
      res.setHeader('Content-Type', 'model/gltf-binary');
    } else if (filePath.endsWith('.gltf')) {
      res.setHeader('Content-Type', 'model/gltf+json');
    }
  };
  app.use(
    '/models',
    express.static(publicModelsDir, {
      maxAge: '1d',
      setHeaders: setGlbHeaders,
    }),
  );
  if (fs.existsSync(distModelsDir)) {
    app.use(
      '/models',
      express.static(distModelsDir, {
        maxAge: '1d',
        setHeaders: setGlbHeaders,
      }),
    );
  }

  app.get('/api/media/hat-video/status', (_req, res) => {
    const resolved = resolveHatVideoPath();
    if (!resolved) {
      res.json({
        exists: false,
        url: defaultHatVideoUrl,
      });
      return;
    }
    const stat = fs.statSync(resolved.filePath);
    res.json({
      exists: stat.size > 0,
      url: resolved.url,
      sizeBytes: stat.size,
      updatedAt: stat.mtime.toISOString(),
    });
  });

  app.post(
    '/api/media/hat-video',
    express.raw({
      type: ['video/mp4', 'video/quicktime', 'video/webm', 'application/octet-stream'],
      limit: '80mb',
    }),
    (req, res) => {
      try {
        const buf = req.body as Buffer | undefined;
        if (!buf || !Buffer.isBuffer(buf) || buf.length < 1024) {
          res.status(400).json({
            error: 'Видеофайл пустой или повреждён. Выберите готовый MP4-ролик.',
          });
          return;
        }
        fs.mkdirSync(publicMediaDir, { recursive: true });
        const publicTarget = path.join(publicMediaDir, hatVideoFilename);
        fs.writeFileSync(publicTarget, buf);

        const distRoot = path.resolve(__dirname, 'dist');
        if (fs.existsSync(distRoot)) {
          fs.mkdirSync(distMediaDir, { recursive: true });
          fs.writeFileSync(path.join(distMediaDir, hatVideoFilename), buf);
        }

        const stat = fs.statSync(publicTarget);
        res.json({
          ok: true,
          url: `/media/${hatVideoFilename}?v=${Math.floor(stat.mtimeMs)}`,
          sizeBytes: stat.size,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Не удалось сохранить видеофайл.';
        res.status(500).json({ error: message });
      }
    },
  );

  app.delete('/api/media/hat-video', (_req, res) => {
    try {
      for (const dir of [publicMediaDir, distMediaDir]) {
        const target = path.join(dir, hatVideoFilename);
        if (fs.existsSync(target)) {
          fs.unlinkSync(target);
        }
      }
      res.json({ ok: true });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Не удалось удалить видеофайл.';
      res.status(500).json({ error: message });
    }
  });

  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/quest/progress', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(liveMonitorHub.getPersistedProgress());
  });

  app.post('/api/quest/progress', (req, res) => {
    const saved = liveMonitorHub.savePersistedProgress(req.body);
    if (!saved) {
      res.status(400).json({ error: 'Некорректный формат прогресса.' });
      return;
    }
    res.json({ ok: true, progress: saved });
  });

  app.delete('/api/quest/progress', (req, res) => {
    const body = (req.body ?? {}) as { snapshot?: unknown };
    const result = liveMonitorHub.clearPersistedProgress(body.snapshot);
    res.json({ ok: true, ...result });
  });

  app.post('/api/tts', async (req, res) => {
    try {
      const { text, persona } = req.body as {
        text?: string;
        persona?: VoicePersona;
      };
      const result = await generateSpeechWav(text ?? '', persona ?? 'narrator');
      res.json(result);
    } catch (err) {
      const { status, message } = getErrorStatusAndMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/trial-hint', async (req, res) => {
    try {
      const { question, standardHint, sisterLabel, wrongAttemptCount } =
        req.body as {
          question?: string;
          standardHint?: string;
          sisterLabel?: string;
          wrongAttemptCount?: number;
        };
      const result = await generateTrialHint({
        question: question ?? '',
        standardHint: standardHint ?? '',
        sisterLabel: sisterLabel ?? 'Сестра',
        wrongAttemptCount: Number(wrongAttemptCount) || 1,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = getErrorStatusAndMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/hat-ceremony', async (req, res) => {
    try {
      const {
        mode,
        milanaHouse,
        nastyaHouse,
        correctCount,
        attemptsCount,
        interviewChoices,
      } = req.body as {
        mode?: 'interview' | 'verdict';
        milanaHouse?: string;
        nastyaHouse?: string;
        correctCount?: number;
        attemptsCount?: number;
        interviewChoices?: string[];
      };

      if (mode === 'interview') {
        const result = await generateHatInterview();
        res.json(result);
        return;
      }

      const result = await generateHatVerdict({
        milanaHouse: milanaHouse ?? 'gryffindor',
        nastyaHouse: nastyaHouse ?? 'ravenclaw',
        correctCount: Number(correctCount) || 7,
        attemptsCount: Number(attemptsCount) || 7,
        interviewChoices: Array.isArray(interviewChoices)
          ? interviewChoices
          : [],
      });
      res.json(result);
    } catch (err) {
      const { status, message } = getErrorStatusAndMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/spell-recognize', async (req, res) => {
    try {
      const { audioBase64, mimeType } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };
      const result = await recognizeVoiceSpell({
        audioBase64: audioBase64 ?? '',
        mimeType: mimeType ?? 'audio/webm',
      });
      res.json(result);
    } catch (err) {
      const { status, message } = getErrorStatusAndMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/riddle-and-finale', async (req, res) => {
    try {
      const {
        kind,
        locationNote,
        milanaHouse,
        nastyaHouse,
        correctCount,
        attemptsCount,
      } = req.body as {
        kind?: 'parent_riddle' | 'victory_wish';
        locationNote?: string;
        milanaHouse?: string;
        nastyaHouse?: string;
        correctCount?: number;
        attemptsCount?: number;
      };

      if (kind === 'parent_riddle') {
        const result = await generateParentRiddle({
          locationNote: locationNote ?? '',
        });
        res.json(result);
        return;
      }

      const result = await generateVictoryWish({
        milanaHouse: milanaHouse ?? 'gryffindor',
        nastyaHouse: nastyaHouse ?? 'ravenclaw',
        correctCount: Number(correctCount) || 7,
        attemptsCount: Number(attemptsCount) || 7,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = getErrorStatusAndMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/vision-check', async (req, res) => {
    try {
      const { imageBase64, mimeType, stage, patronusAnimal, attempt } =
        req.body as {
          imageBase64?: string;
          mimeType?: string;
          stage?: VisionStage;
          patronusAnimal?: PatronusAnimal;
          attempt?: number;
        };

      const validStages: VisionStage[] = [
        'metal_puzzle',
        'painted_casket',
        'assembled_puzzle',
      ];
      if (!stage || !validStages.includes(stage)) {
        res.status(400).json({ error: 'Некорректный этап проверки.' });
        return;
      }

      const result = await verifyQuestObjectPhoto({
        imageBase64: imageBase64 ?? '',
        mimeType: mimeType ?? 'image/jpeg',
        stage,
        patronusAnimal: patronusAnimal === 'owl' ? 'owl' : 'fox',
        attempt: Number(attempt) || 1,
      });

      liveMonitorHub.recordVisionPhotoCheck({
        stage,
        attempt: Number(attempt) || 1,
        passed: result.passed,
        reactionText: result.reactionText,
        hintText: result.hintText,
        imageBase64: imageBase64 ?? '',
        mimeType: mimeType ?? 'image/jpeg',
      });

      res.json(result);
    } catch (err) {
      const { status, message } = getErrorStatusAndMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.get('/api/live/state', (req, res) => {
    const pin = typeof req.query.pin === 'string' ? req.query.pin : '';
    if (!liveMonitorHub.isValidPin(pin)) {
      res.status(401).json({ error: 'Неверный PIN-код родителей.' });
      return;
    }
    res.json(liveMonitorHub.getState());
  });

  app.post('/api/live/command', (req, res) => {
    const { pin, action, stage, text, persona, message } = req.body as {
      pin?: string;
      action?: 'approve_stage' | 'speak' | 'request_peek' | 'clear_history';
      stage?: LiveVisionStage;
      text?: string;
      persona?: LiveVoicePersona;
      message?: string;
    };
    if (!liveMonitorHub.isValidPin(pin)) {
      res.status(401).json({ error: 'Неверный PIN-код родителей.' });
      return;
    }
    if (action === 'approve_stage' && stage) {
      res.json({ ok: true, ...liveMonitorHub.issueApproveStage(stage, message) });
      return;
    }
    if (action === 'speak' && text) {
      res.json({
        ok: true,
        ...liveMonitorHub.issueSpeak(text, persona ?? 'owl'),
      });
      return;
    }
    if (action === 'request_peek') {
      res.json({ ok: true, ...liveMonitorHub.issuePeekRequest() });
      return;
    }
    if (action === 'clear_history') {
      liveMonitorHub.clearHistory();
      res.json({ ok: true });
      return;
    }
    res.status(400).json({ error: 'Неизвестная команда пульта.' });
  });

  app.post('/api/ai/chapter2-riddle', async (req, res) => {
    try {
      const { cacheNumber, locationNote, patronusAnimal } = req.body as {
        cacheNumber?: number;
        locationNote?: string;
        patronusAnimal?: PatronusAnimal;
      };
      const safeNum = (
        cacheNumber === 1 || cacheNumber === 2 || cacheNumber === 3 || cacheNumber === 4
          ? cacheNumber
          : 1
      ) as 1 | 2 | 3 | 4;

      const result = await generateChapter2CacheRiddle({
        cacheNumber: safeNum,
        locationNote: locationNote ?? '',
        patronusAnimal: patronusAnimal === 'owl' ? 'owl' : 'fox',
      });
      res.json(result);
    } catch (err) {
      const { status, message } = getErrorStatusAndMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: true,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  const httpServer = http.createServer(app);
  liveMonitorHub.attach(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Hogwarts quest server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
