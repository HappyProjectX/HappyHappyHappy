import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Compass, Volume2, X } from 'lucide-react';
import { magicAudio } from '../audio/magicAudio';
import {
  getActiveConstellationIndex,
  getConstellationNodes,
  type ConstellationNode,
} from '../game/constellations';
import {
  stageNumberToPhase,
  type PlayableStageNumber,
  type QuestState,
} from '../game/rules';
import type { VoicePersona } from '../services/aiClient';

interface ConstellationMapProps {
  questState: QuestState;
  onReplayVoice?: (text: string, persona?: VoicePersona) => void;
  onJumpToStage?: (stage: PlayableStageNumber) => void;
}

function getStatusText(node: ConstellationNode): {
  symbol: string;
  label: string;
  toneClass: string;
} {
  if (node.status === 'lit') {
    return {
      symbol: '✦',
      label: 'Зажжено',
      toneClass: 'text-[#f3d082]',
    };
  }
  if (node.status === 'active') {
    return {
      symbol: '◈',
      label: 'Текущая звезда',
      toneClass: 'text-[#7dd3fc]',
    };
  }
  return {
    symbol: '○',
    label: 'Впереди',
    toneClass: 'text-[#9eb1cf]',
  };
}

export const ConstellationMap: React.FC<ConstellationMapProps> = ({
  questState,
  onReplayVoice,
  onJumpToStage,
}) => {
  const nodes = getConstellationNodes(questState);
  const litCount = nodes.filter((n) => n.status === 'lit').length;
  const defaultFocus = getActiveConstellationIndex(nodes);

  const [open, setOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<1 | 2 | 3 | 4>(defaultFocus);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSelectedIndex(defaultFocus);
  }, [defaultFocus, questState.phase]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const selectedNode =
    nodes.find((n) => n.index === selectedIndex) ?? nodes[0];
  const statusInfo = getStatusText(selectedNode);

  const handleSelectStar = (node: ConstellationNode) => {
    setSelectedIndex(node.index);
    magicAudio.playLumosSpark(Math.min(3, node.index));
    if (!open) {
      setOpen(true);
    }
  };

  const getStageAudioPrompt = (node: ConstellationNode): string | null => {
    if (node.index === 1 && (node.status === 'active' || node.status === 'lit')) {
      return questState.config.cache1Text;
    }
    if (node.index === 2 && (node.status === 'active' || node.status === 'lit')) {
      return questState.config.cache2Text;
    }
    if (node.index === 3 && (node.status === 'active' || node.status === 'lit')) {
      return questState.config.cache3Text;
    }
    if (node.index === 4 && node.status === 'lit') {
      return questState.config.cache4Text;
    }
    return null;
  };

  const audioPrompt = getStageAudioPrompt(selectedNode);

  return (
    <div ref={rootRef} className="relative flex items-center">
      {/* Compact Interactive Constellation Ribbon Trigger */}
      <button
        type="button"
        onClick={() => {
          magicAudio.playLumosSpark(Math.max(1, Math.min(3, litCount + 1)));
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-label={`Карта созвездий: зажжено ${litCount} из 4`}
        title="Открыть интерактивную карту созвездий"
        className={`group flex h-8 items-center gap-2 rounded-lg border px-2.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#7dd3fc] ${
          open
            ? 'border-[#7dd3fc]/60 bg-[#0b1f44]/95 text-[#fff3cf]'
            : 'border-[#e6b85c]/26 bg-[#071128]/75 text-[#f3e4bd] hover:border-[#e6b85c]/55'
        }`}
      >
        <svg
          viewBox="0 0 92 22"
          className="h-[18px] w-[78px] shrink-0"
          fill="none"
          aria-hidden="true"
        >
          {/* Celestial constellation spine */}
          {[0, 1, 2].map((idx) => {
            const from = nodes[idx];
            const to = nodes[idx + 1];
            const x1 = 10 + idx * 24;
            const y1 = idx % 2 === 0 ? 14 : 7;
            const x2 = 10 + (idx + 1) * 24;
            const y2 = (idx + 1) % 2 === 0 ? 14 : 7;
            const litEdge = from.status === 'lit' && (to.status === 'lit' || to.status === 'active');
            return (
              <line
                key={from.id}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={litEdge ? '#f3d082' : 'rgba(125, 211, 252, 0.34)'}
                strokeWidth={litEdge ? '1.35' : '0.9'}
                strokeDasharray={litEdge ? undefined : '2.5 2'}
              />
            );
          })}
          {nodes.map((node, idx) => {
            const cx = 10 + idx * 24;
            const cy = idx % 2 === 0 ? 14 : 7;
            const isLit = node.status === 'lit';
            const isActive = node.status === 'active';
            return (
              <g key={node.id}>
                {isActive && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="6.2"
                    stroke="#7dd3fc"
                    strokeWidth="0.9"
                    strokeOpacity="0.85"
                    fill="rgba(125, 211, 252, 0.14)"
                  />
                )}
                <polygon
                  points={`${cx},${cy - 4} ${cx + 3.4},${cy} ${cx},${cy + 4} ${cx - 3.4},${cy}`}
                  fill={
                    isLit
                      ? '#f3d082'
                      : isActive
                        ? '#cbefff'
                        : 'rgba(13, 25, 52, 0.9)'
                  }
                  stroke={
                    isLit
                      ? '#fff7df'
                      : isActive
                        ? '#7dd3fc'
                        : 'rgba(230, 184, 92, 0.42)'
                  }
                  strokeWidth="1"
                />
              </g>
            );
          })}
        </svg>

        <span className="hidden text-[11px] font-semibold tracking-wide text-[#f3e4bd] sm:inline">
          Созвездия
        </span>
        <span className="font-mono text-[11px] font-semibold text-[#7dd3fc] tabular-nums">
          {litCount}/4
        </span>
      </button>

      {/* Expandable Interactive Star Chart Popover */}
      {open && (
        <div
          role="dialog"
          aria-label="Интерактивная карта созвездий квеста"
          className="cinema-glass fixed left-3 right-3 top-16 z-40 mx-auto max-w-md rounded-2xl p-4 sm:absolute sm:left-0 sm:right-auto sm:top-11 sm:w-[440px] sm:max-w-[92vw]"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[#7dd3fc]">
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Небесная карта обсерватории</span>
              </div>
              <h3 className="font-display cinema-gold-title mt-0.5 text-base font-bold sm:text-lg">
                Созвездия пути Хранительниц
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Закрыть карту созвездий"
              className="cinema-btn-obsidian flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#9eb1cf]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Interactive Celestial Star Map SVG */}
          <div className="cinema-inset-surface relative mt-3 overflow-hidden rounded-xl p-2">
            <svg
              viewBox="0 0 420 156"
              className="h-auto w-full select-none"
              role="img"
              aria-label="Схема четырёх созвездий квеста"
            >
              <defs>
                <linearGradient id="constellation-lit-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#f3d082" />
                  <stop offset="100%" stopColor="#7dd3fc" />
                </linearGradient>
                <radialGradient id="star-halo-gold" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#fff3cf" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#e6b85c" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="star-halo-ice" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#cbefff" stopOpacity="0.62" />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Subtle Astronomical Coordinate Grid Arcs */}
              <g stroke="rgba(125, 211, 252, 0.12)" strokeWidth="0.7" fill="none">
                <ellipse cx="210" cy="82" rx="194" ry="64" strokeDasharray="3 5" />
                <ellipse cx="210" cy="82" rx="128" ry="42" strokeDasharray="2 5" />
                <line x1="16" y1="82" x2="404" y2="82" />
                <line x1="210" y1="10" x2="210" y2="150" />
              </g>

              {/* Faint background reference stars */}
              {[
                { x: 24, y: 24, r: 0.9 },
                { x: 96, y: 22, r: 1.0 },
                { x: 112, y: 134, r: 1.1 },
                { x: 205, y: 20, r: 0.9 },
                { x: 224, y: 140, r: 1.0 },
                { x: 318, y: 24, r: 0.9 },
                { x: 332, y: 136, r: 1.1 },
                { x: 398, y: 124, r: 0.9 },
              ].map((bg, i) => (
                <circle
                  key={`bg-${i}`}
                  cx={bg.x}
                  cy={bg.y}
                  r={bg.r}
                  fill="#cbefff"
                  fillOpacity="0.32"
                />
              ))}

              {/* Main Progression Arc Connecting All 4 Constellations */}
              {[0, 1, 2].map((idx) => {
                const a = nodes[idx];
                const b = nodes[idx + 1];
                const litArc = a.status === 'lit' && (b.status === 'lit' || b.status === 'active');
                const mx = (a.x + b.x) / 2;
                const my = Math.min(a.y, b.y) - 14;
                return (
                  <path
                    key={`arc-${a.id}`}
                    d={`M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`}
                    fill="none"
                    stroke={
                      litArc
                        ? 'url(#constellation-lit-grad)'
                        : 'rgba(230, 184, 92, 0.24)'
                    }
                    strokeWidth={litArc ? '2' : '1.15'}
                    strokeDasharray={litArc ? undefined : '4 4'}
                  />
                );
              })}

              {/* Individual Constellation Sub-Graphs + Interactive Primary Stars */}
              {nodes.map((node) => {
                const isLit = node.status === 'lit';
                const isActive = node.status === 'active';
                const isSelected = selectedNode.id === node.id;

                const resolvePt = (idx: number) =>
                  idx === -1
                    ? { x: node.x, y: node.y }
                    : node.companions[idx];

                const lineColor = isLit
                  ? 'rgba(243, 208, 130, 0.72)'
                  : isActive
                    ? 'rgba(125, 211, 252, 0.65)'
                    : 'rgba(158, 177, 207, 0.22)';

                return (
                  <g
                    key={node.id}
                    onClick={() => handleSelectStar(node)}
                    role="button"
                    tabIndex={0}
                    aria-label={`${node.stageTitle}: ${node.name}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectStar(node);
                      }
                    }}
                    className="cursor-pointer focus:outline-none"
                  >
                    {/* Hit area */}
                    <circle cx={node.x} cy={node.y} r="28" fill="transparent" />

                    {/* Constellation filament edges */}
                    {node.edges.map(([fromIdx, toIdx], eIdx) => {
                      const p1 = resolvePt(fromIdx);
                      const p2 = resolvePt(toIdx);
                      return (
                        <line
                          key={`${node.id}-e-${eIdx}`}
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke={lineColor}
                          strokeWidth={isLit || isActive ? '1.1' : '0.8'}
                        />
                      );
                    })}

                    {/* Companion micro-stars */}
                    {node.companions.map((pt, cIdx) => (
                      <circle
                        key={`${node.id}-c-${cIdx}`}
                        cx={pt.x}
                        cy={pt.y}
                        r={pt.r}
                        fill={
                          isLit
                            ? '#fff3cf'
                            : isActive
                              ? '#cbefff'
                              : '#64748b'
                        }
                        fillOpacity={isLit ? 0.9 : isActive ? 0.85 : 0.45}
                      />
                    ))}

                    {/* Halo glow for lit / active stars */}
                    {(isLit || isActive) && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r="18"
                        fill={
                          isLit
                            ? 'url(#star-halo-gold)'
                            : 'url(#star-halo-ice)'
                        }
                      />
                    )}

                    {/* Selected focus astrolabe ring */}
                    {isSelected && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r="12.5"
                        fill="none"
                        stroke={isLit ? '#fff3cf' : '#7dd3fc'}
                        strokeWidth="1.2"
                        strokeDasharray="3 2.5"
                      />
                    )}

                    {/* Primary 4-point Compass Star */}
                    <polygon
                      points={`${node.x},${node.y - 8.5} ${node.x + 2.6},${node.y - 2.6} ${node.x + 8.5},${node.y} ${node.x + 2.6},${node.y + 2.6} ${node.x},${node.y + 8.5} ${node.x - 2.6},${node.y + 2.6} ${node.x - 8.5},${node.y} ${node.x - 2.6},${node.y - 2.6}`}
                      fill={
                        isLit
                          ? '#fff3cf'
                          : isActive
                            ? '#7dd3fc'
                            : '#0b1630'
                      }
                      stroke={
                        isLit
                          ? '#e6b85c'
                          : isActive
                            ? '#cbefff'
                            : '#64748b'
                      }
                      strokeWidth="1.15"
                    />

                    {/* Roman Stage Index beneath constellation */}
                    <text
                      x={node.x}
                      y={node.y + 21}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill={
                        isLit
                          ? '#f3d082'
                          : isActive
                            ? '#cbefff'
                            : '#7c90b2'
                      }
                    >
                      {node.index === 1
                        ? 'I'
                        : node.index === 2
                          ? 'II'
                          : node.index === 3
                            ? 'III'
                            : 'IV'}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Interactive Star Selector Tabs */}
          <div className="mt-2.5 grid grid-cols-4 gap-1.5">
            {nodes.map((node) => {
              const isSelected = node.id === selectedNode.id;
              return (
                <button
                  key={`tab-${node.id}`}
                  type="button"
                  onClick={() => handleSelectStar(node)}
                  className={`flex min-h-[34px] items-center justify-center gap-1 rounded-lg border px-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'border-[#f3d082]/70 bg-[#e6b85c]/18 text-[#fff3cf]'
                      : node.status === 'lit'
                        ? 'border-[#e6b85c]/30 bg-[#08132c] text-[#f3d082] hover:border-[#e6b85c]/55'
                        : 'border-[#7dd3fc]/20 bg-[#060f24] text-[#9eb1cf] hover:text-[#e8eef9]'
                  }`}
                >
                  {node.status === 'lit' && (
                    <Check className="h-3 w-3 shrink-0 text-[#e6b85c]" aria-hidden="true" />
                  )}
                  <span className="truncate">{node.index}. {node.name.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>

          {/* Selected Constellation Details */}
          <div className="mt-3 border-t border-[#e6b85c]/20 pt-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span className="text-[#fff3cf]">{selectedNode.stageTitle}</span>
                <span aria-hidden="true" className="text-[#9eb1cf]">·</span>
                <span className={statusInfo.toneClass}>
                  {statusInfo.symbol} {statusInfo.label}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {audioPrompt && onReplayVoice && (
                  <button
                    type="button"
                    onClick={() =>
                      onReplayVoice(
                        audioPrompt,
                        selectedNode.index === 4 ? 'hat' : 'owl',
                      )
                    }
                    className="cinema-btn-obsidian inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap"
                  >
                    <Volume2 className="h-3 w-3 text-[#7dd3fc]" aria-hidden="true" />
                    <span>Озвучить</span>
                  </button>
                )}

                {onJumpToStage &&
                  selectedNode.index <= 3 &&
                  questState.phase !==
                    stageNumberToPhase(selectedNode.index as PlayableStageNumber) && (
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToStage(selectedNode.index as PlayableStageNumber);
                        setOpen(false);
                      }}
                      className="cinema-btn-patronus inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold whitespace-nowrap"
                    >
                      <span>Перейти на {selectedNode.index} этап</span>
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
              </div>
            </div>

            <p className="mt-1.5 text-xs leading-relaxed text-[#e8eef9]">
              <strong className="text-[#f3d082]">{selectedNode.name}:</strong>{' '}
              {selectedNode.description}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
