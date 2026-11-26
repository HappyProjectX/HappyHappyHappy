import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Eye,
  ImageUp,
  KeyRound,
  Loader2,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import {
  PARENT_BYPASS_CODE,
  type PatronusAnimal,
  type VisionStage,
} from '../game/chapter2Data';
import {
  checkVisionStage,
  type VisionCheckResult,
  type VoicePersona,
} from '../services/aiClient';

interface MagicEyeScannerProps {
  stage: VisionStage;
  patronusAnimal: PatronusAnimal;
  frameGuide: string;
  verified: boolean;
  onVerified: (reactionText: string) => void;
  onReplayVoice: (text: string, persona?: VoicePersona) => void;
  onCameraReadyChange?: (ready: boolean) => void;
  onProcessingChange?: (processing: boolean) => void;
  peekGrabberRef?: React.MutableRefObject<(() => string | null) | null>;
}

const OUTER_TICKS = Array.from({ length: 36 }, (_, idx) => idx * 10);

function resizeToJpegBase64(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
): string {
  const maxDim = 1200;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH, 1));
  const w = Math.max(160, Math.round(srcW * scale));
  const h = Math.max(120, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return '';
  }
  ctx.drawImage(source, 0, 0, w, h);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  canvas.width = 0;
  canvas.height = 0;
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

const AstrolabeViewfinderOverlay: React.FC<{
  checking: boolean;
  verified: boolean;
}> = ({ checking, verified }) => {
  const outerRingColor = verified
    ? '#6ee7b7'
    : checking
      ? '#fff3cf'
      : '#e6b85c';
  const innerRingColor = verified ? '#fde68a' : '#7dd3fc';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Subtle lens vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(5,11,24,0) 48%, rgba(4,9,22,0.58) 100%)',
        }}
      />

      {/* Animated scanning beam during Gemini Vision analysis */}
      {checking && (
        <div
          className="astrolabe-scan-beam absolute inset-x-0 top-0 h-full"
          style={{
            background:
              'linear-gradient(180deg, rgba(125,211,252,0) 36%, rgba(125,211,252,0.22) 48%, rgba(255,243,207,0.85) 50%, rgba(230,184,92,0.24) 52%, rgba(230,184,92,0) 64%)',
          }}
        />
      )}

      {/* Vector SVG Astrolabe Rings + Filigree L-Corners */}
      <svg
        viewBox="0 0 320 180"
        className="h-full w-full"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
      >
        {/* Outer rotating graduated gold ring */}
        <g
          className={
            verified
              ? ''
              : checking
                ? 'astrolabe-ring-outer-fast'
                : 'astrolabe-ring-outer'
          }
          style={{ transformOrigin: '160px 90px' }}
        >
          <circle
            cx="160"
            cy="90"
            r="68"
            stroke={outerRingColor}
            strokeWidth="0.9"
            strokeOpacity={checking ? '0.88' : '0.62'}
            strokeDasharray="16 5 3 5"
          />
          <circle
            cx="160"
            cy="90"
            r="62"
            stroke={outerRingColor}
            strokeWidth="0.55"
            strokeOpacity="0.42"
          />
          {OUTER_TICKS.map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const isCardinal = deg % 90 === 0;
            const isMajor = deg % 30 === 0;
            const r1 = isCardinal ? 58 : isMajor ? 61 : 64;
            const r2 = isCardinal ? 71 : 68;
            return (
              <line
                key={deg}
                x1={160 + Math.cos(rad) * r1}
                y1={90 + Math.sin(rad) * r1}
                x2={160 + Math.cos(rad) * r2}
                y2={90 + Math.sin(rad) * r2}
                stroke={outerRingColor}
                strokeWidth={isCardinal ? '1.3' : '0.75'}
                strokeOpacity={isCardinal ? '0.92' : '0.52'}
              />
            );
          })}
          {/* Cardinal diamond stars on outer astrolabe ring */}
          {[0, 90, 180, 270].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const cx = 160 + Math.cos(rad) * 73.5;
            const cy = 90 + Math.sin(rad) * 73.5;
            return (
              <polygon
                key={`star-${deg}`}
                points={`${cx},${cy - 2.6} ${cx + 2.2},${cy} ${cx},${cy + 2.6} ${cx - 2.2},${cy}`}
                fill={outerRingColor}
                fillOpacity="0.9"
              />
            );
          })}
        </g>

        {/* Inner counter-rotating silvery-ice Patronus runic ring */}
        <g
          className={
            verified
              ? ''
              : checking
                ? 'astrolabe-ring-inner-fast'
                : 'astrolabe-ring-inner'
          }
          style={{ transformOrigin: '160px 90px' }}
        >
          <circle
            cx="160"
            cy="90"
            r="46"
            stroke={innerRingColor}
            strokeWidth="0.95"
            strokeOpacity={checking ? '0.9' : '0.58'}
            strokeDasharray="10 6 2 6"
          />
          <circle
            cx="160"
            cy="90"
            r="41"
            stroke={innerRingColor}
            strokeWidth="0.5"
            strokeOpacity="0.35"
          />
          {/* Engraved celestial arcs & runic ticks */}
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const x = 160 + Math.cos(rad) * 43.5;
            const y = 90 + Math.sin(rad) * 43.5;
            return (
              <circle
                key={`rune-${deg}`}
                cx={x}
                cy={y}
                r="1.45"
                fill={innerRingColor}
                fillOpacity="0.88"
              />
            );
          })}
          {/* Fine inscribed hexagram hints */}
          <path
            d="M160 46 L198 112 L122 112 Z"
            stroke={innerRingColor}
            strokeWidth="0.55"
            strokeOpacity="0.32"
          />
        </g>

        {/* Static precision center reticle */}
        <g stroke={outerRingColor} strokeOpacity="0.65" strokeWidth="0.8">
          <line x1="150" y1="90" x2="156" y2="90" />
          <line x1="164" y1="90" x2="170" y2="90" />
          <line x1="160" y1="80" x2="160" y2="86" />
          <line x1="160" y1="94" x2="160" y2="100" />
          <circle cx="160" cy="90" r="1.5" fill={outerRingColor} />
        </g>

        {/* Golden Filigree L-Corner Brackets */}
        <g stroke={outerRingColor} strokeLinecap="round">
          {/* Top-left */}
          <path d="M12 34 V14 Q12 10 16 10 H36" strokeWidth="1.4" strokeOpacity="0.86" />
          <path d="M16 26 V16 Q16 14 18 14 H28" strokeWidth="0.7" strokeOpacity="0.5" />
          {/* Top-right */}
          <path d="M308 34 V14 Q308 10 304 10 H284" strokeWidth="1.4" strokeOpacity="0.86" />
          <path d="M304 26 V16 Q304 14 302 14 H292" strokeWidth="0.7" strokeOpacity="0.5" />
          {/* Bottom-left */}
          <path d="M12 146 V166 Q12 170 16 170 H36" strokeWidth="1.4" strokeOpacity="0.86" />
          <path d="M16 154 V164 Q16 166 18 166 H28" strokeWidth="0.7" strokeOpacity="0.5" />
          {/* Bottom-right */}
          <path d="M308 146 V166 Q308 170 304 170 H284" strokeWidth="1.4" strokeOpacity="0.86" />
          <path d="M304 154 V164 Q304 166 302 166 H292" strokeWidth="0.7" strokeOpacity="0.5" />
        </g>
      </svg>
    </div>
  );
};

export const MagicEyeScanner: React.FC<MagicEyeScannerProps> = ({
  stage,
  patronusAnimal,
  frameGuide,
  verified,
  onVerified,
  onReplayVoice,
  onCameraReadyChange,
  onProcessingChange,
  peekGrabberRef,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [decodingFile, setDecodingFile] = useState(false);
  const [attempt, setAttempt] = useState(1);
  const [result, setResult] = useState<VisionCheckResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bypassOpen, setBypassOpen] = useState(false);
  const [bypassCode, setBypassCode] = useState('');

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setCameraError(
        'Магловское зеркальце тут не ловит магию — нажмите «Достать колдофото из мантии».',
      );
      return;
    }
    stopCamera();
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 800 },
              height: { ideal: 600 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        if (video.readyState < 1) {
          await new Promise<void>((resolve) => {
            const onReady = () => {
              video.removeEventListener('loadedmetadata', onReady);
              resolve();
            };
            video.addEventListener('loadedmetadata', onReady);
            window.setTimeout(resolve, 1500);
          });
        }
        await video.play().catch(() => {});
        setCameraReady(video.videoWidth > 0 || stream.active);
      } else {
        setCameraReady(false);
      }
    } catch {
      setCameraError(
        'Волшебное Око зажмурилось или спряталось в шапке-невидимке — используйте «Достать колдофото из мантии».',
      );
      setCameraReady(false);
    }
  }, [stopCamera]);

  useEffect(() => {
    onCameraReadyChange?.(cameraReady);
  }, [cameraReady, onCameraReadyChange]);

  useEffect(() => {
    onProcessingChange?.(checking || decodingFile);
  }, [checking, decodingFile, onProcessingChange]);

  useEffect(() => {
    if (!peekGrabberRef) return;
    peekGrabberRef.current = () => {
      const video = videoRef.current;
      if (!video || !cameraReady || video.videoWidth === 0 || video.videoHeight === 0) {
        return null;
      }
      const maxDim = 640;
      const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight, 1));
      const w = Math.max(160, Math.round(video.videoWidth * scale));
      const h = Math.max(120, Math.round(video.videoHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        canvas.width = 0;
        canvas.height = 0;
        return null;
      }
      ctx.drawImage(video, 0, 0, w, h);
      const url = canvas.toDataURL('image/jpeg', 0.72);
      canvas.width = 0;
      canvas.height = 0;
      return url;
    };
    return () => {
      peekGrabberRef.current = null;
    };
  }, [cameraReady, peekGrabberRef]);

  useEffect(() => {
    setResult(null);
    setErrorMsg(null);
    setAttempt(1);
    setBypassOpen(false);
    setBypassCode('');
    if (!verified) {
      void startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
      onCameraReadyChange?.(false);
      onProcessingChange?.(false);
    };
  }, [stage, verified, startCamera, stopCamera, onCameraReadyChange, onProcessingChange]);

  const submitBase64Frame = async (base64: string, mimeType = 'image/jpeg') => {
    if (!base64 || base64.length < 64) {
      setErrorMsg(
        'В Оке мелькнул туман Дементоров! Попробуйте ещё раз или нажмите «Достать колдофото из мантии».',
      );
      return;
    }
    setChecking(true);
    setErrorMsg(null);
    try {
      const res = await checkVisionStage({
        imageBase64: base64,
        mimeType,
        stage,
        patronusAnimal,
        attempt,
      });
      setResult(res);
      setAttempt((a) => a + 1);
      onReplayVoice(res.reactionText, 'owl');
      if (res.passed) {
        stopCamera();
        onVerified(res.reactionText);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Магическое Око чихнуло от летучего пороха — попробуйте ещё раз или введите код родителей.',
      );
    } finally {
      setChecking(false);
    }
  };

  const handleCaptureCamera = () => {
    const video = videoRef.current;
    if (!video || !cameraReady || video.videoWidth === 0 || video.videoHeight === 0) {
      setErrorMsg(
        'Око ещё полирует свой монокль. Подождите секунду или нажмите «Достать колдофото из мантии».',
      );
      return;
    }
    const base64 = resizeToJpegBase64(
      video,
      video.videoWidth,
      video.videoHeight,
    );
    void submitBase64Frame(base64, 'image/jpeg');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setDecodingFile(true);

    // Pause live camera stream while decoding gallery photo to keep RAM footprint tiny
    stopCamera();

    try {
      let base64 = '';
      if (typeof createImageBitmap === 'function') {
        let bitmap: ImageBitmap | null = null;
        try {
          bitmap = await createImageBitmap(file, {
            resizeWidth: 1200,
            resizeQuality: 'high',
          });
          base64 = resizeToJpegBase64(bitmap, bitmap.width, bitmap.height);
        } finally {
          bitmap?.close();
        }
      }

      if (!base64) {
        const url = URL.createObjectURL(file);
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error('decode_failed'));
            el.src = url;
          });
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            base64 = resizeToJpegBase64(img, img.naturalWidth, img.naturalHeight);
          }
        } finally {
          URL.revokeObjectURL(url);
        }
      }

      if (!base64) {
        setErrorMsg(
          'Магловский снимок не проявляется даже под «Ревелио!». Попробуйте другой колдоснимок (JPG или PNG).',
        );
        return;
      }

      await submitBase64Frame(base64, 'image/jpeg');
    } catch {
      setErrorMsg(
        'Магловский снимок не проявляется даже под «Ревелио!». Попробуйте другой колдоснимок (JPG или PNG).',
      );
    } finally {
      setDecodingFile(false);
    }
  };

  const handleBypassChange = (val: string) => {
    setBypassCode(val);
    if (val.trim() === PARENT_BYPASS_CODE) {
      const msg =
        'Волшебное Око Грюма подтверждает! Заклятие сработало, путь открыт!';
      setResult({ passed: true, reactionText: msg, hintText: '' });
      setBypassOpen(false);
      setBypassCode('');
      stopCamera();
      onReplayVoice(msg, 'owl');
      onVerified(msg);
    }
  };

  if (verified) {
    return (
      <div
        className="mt-3 rounded-xl border border-emerald-400/40 px-4 py-3 text-xs text-emerald-100 sm:text-sm"
        style={{
          background:
            'linear-gradient(135deg, rgba(6, 36, 32, 0.86) 0%, rgba(7, 22, 36, 0.9) 100%)',
          boxShadow:
            'inset 0 1px 0 rgba(110, 231, 183, 0.28), 0 8px 24px rgba(2, 10, 18, 0.5)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-emerald-300/60 bg-emerald-400/15 text-emerald-300 shadow-[0_0_12px_rgba(110,231,183,0.3)]">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <span className="leading-relaxed">
              {result?.reactionText ||
                'Волшебное Око засчитало этот этап!'}
            </span>
          </div>
          {result?.reactionText && (
            <button
              type="button"
              onClick={() => onReplayVoice(result.reactionText, 'owl')}
              aria-label="Озвучить ответ"
              className="shrink-0 rounded-lg border border-emerald-300/35 bg-emerald-950/60 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 transition-colors hover:border-emerald-300/65 hover:text-emerald-100"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    );
  }

  const busy = checking || decodingFile;

  return (
    <div className="cinema-inset-surface mt-3 rounded-xl p-3 sm:p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[#f3d082]">
          <Eye className="h-4 w-4 text-[#7dd3fc]" aria-hidden="true" />
          <span>Магическое Око Обсерватории</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(cameraReady || busy) && (
            <span className="rounded-md border border-[#7dd3fc]/30 bg-[#0a1d3d]/80 px-2 py-0.5 text-[10px] font-semibold text-[#cbefff]">
              Эконом-режим магии (3D)
            </span>
          )}
          <span className="text-[11px] text-[#9eb1cf]">{frameGuide}</span>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-[204px_1fr] sm:items-center">
        {/* Live Camera Viewfinder with Animated SVG Astrolabe */}
        <div
          className="relative aspect-video w-full overflow-hidden rounded-xl border bg-[#040814]"
          style={{
            borderColor: busy
              ? 'rgba(125, 211, 252, 0.65)'
              : 'rgba(230, 184, 92, 0.36)',
            boxShadow: busy
              ? '0 0 22px rgba(125, 211, 252, 0.2), inset 0 0 18px rgba(4, 9, 22, 0.7)'
              : 'inset 0 0 18px rgba(4, 9, 22, 0.7)',
          }}
        >
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            onLoadedMetadata={() => {
              if (videoRef.current && videoRef.current.videoWidth > 0) {
                setCameraReady(true);
              }
            }}
            className={`h-full w-full object-cover transition-opacity duration-300 ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
          />
          {!cameraReady && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center text-[11px] text-[#9eb1cf]">
              <Camera className="mb-1 h-5 w-5 text-[#e6b85c]/75" aria-hidden="true" />
              <span>{cameraError ? 'Око Грюма задремало' : 'Протираю Волшебное Око…'}</span>
            </div>
          )}

          {/* Animated Magic Astrolabe SVG Viewfinder Overlay */}
          <AstrolabeViewfinderOverlay checking={busy} verified={verified} />
        </div>

        {/* Action Controls + Safety Fallbacks */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || !cameraReady}
              onClick={handleCaptureCamera}
              className="cinema-btn-patronus inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none sm:text-sm whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#cbefff]"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {decodingFile
                  ? 'Колдую «Редукцио!» над снимком…'
                  : checking
                    ? 'Трелони гадает на колдофото…'
                    : 'Щёлкнуть Волшебным Оком!'}
              </span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileUpload(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="cinema-btn-obsidian inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-45 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#f3d082]"
            >
              <ImageUp className="h-4 w-4 text-[#e6b85c]" aria-hidden="true" />
              <span>Достать колдофото из мантии</span>
            </button>

            {cameraError && (
              <button
                type="button"
                onClick={() => void startCamera()}
                title="Освежить заклятие Ока"
                aria-label="Освежить заклятие Ока"
                className="cinema-btn-obsidian inline-flex h-[42px] w-[42px] items-center justify-center rounded-xl text-[#9eb1cf] hover:text-[#fff3cf] shrink-0"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setBypassOpen((v) => !v)}
              title="Тайный пароль Ордена Феникса"
              aria-label="Тайный пароль Ордена Феникса"
              className="inline-flex h-[42px] items-center gap-1.5 rounded-xl border border-[#e6b85c]/20 bg-[#060e22]/85 px-2.5 text-[11px] font-medium text-[#9eb1cf] transition-colors hover:border-[#e6b85c]/45 hover:text-[#f3d082] whitespace-nowrap shrink-0"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Пароль</span>
            </button>
          </div>

          {bypassOpen && (
            <div className="flex items-center gap-2 rounded-lg border border-[#e6b85c]/30 bg-[#071128] px-3 py-1.5">
              <label
                htmlFor={`bypass-${stage}`}
                className="text-[11px] font-medium text-[#f3d082] whitespace-nowrap"
              >
                Пароль Ордена:
              </label>
              <input
                id={`bypass-${stage}`}
                type="password"
                inputMode="numeric"
                value={bypassCode}
                onChange={(e) => handleBypassChange(e.target.value)}
                placeholder="3 цифры"
                className="cinema-input w-24 rounded-md px-2 py-1 font-mono text-xs tabular-nums"
              />
            </div>
          )}

          {cameraError && !result && !errorMsg && (
            <p className="text-[11px] text-[#9eb1cf]">{cameraError}</p>
          )}

          {errorMsg && (
            <p className="text-xs text-rose-300" role="alert">
              {errorMsg}
            </p>
          )}

          {result && !result.passed && (
            <div
              role="status"
              className="rounded-lg border border-[#e6b85c]/35 bg-[#121931]/90 px-3 py-2 text-xs text-[#fff3cf]"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#f3d082]">
                    {result.reactionText}
                  </p>
                  {result.hintText && (
                    <p className="mt-0.5 text-[#e8eef9]/90">{result.hintText}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onReplayVoice(result.reactionText, 'owl')}
                  aria-label="Озвучить подсказку"
                  className="shrink-0 rounded-md border border-[#e6b85c]/30 p-1.5 text-[#f3d082] transition-colors hover:border-[#e6b85c]/65 hover:bg-[#e6b85c]/15"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
