import type { QuestState } from './rules';

export type ConstellationStatus = 'lit' | 'active' | 'locked';

export interface StarPoint {
  x: number;
  y: number;
  r: number;
}

export interface ConstellationNode {
  id: 'steel' | 'chameleon' | 'patronus' | 'crown';
  index: 1 | 2 | 3 | 4;
  name: string;
  stageTitle: string;
  description: string;
  status: ConstellationStatus;
  verified: boolean;
  /** Primary star coordinates in 420x156 SVG space */
  x: number;
  y: number;
  /** Companion micro-stars forming this constellation's miniature figure */
  companions: StarPoint[];
  /** Polyline edges between companion stars [fromIdx, toIdx] where -1 refers to primary star */
  edges: Array<[number, number]>;
}

export function getConstellationNodes(state: QuestState): ConstellationNode[] {
  const isFox = state.config.patronusAnimal === 'fox';
  const patronusAnimalLabel = isFox
    ? 'Серебристая Лиса'
    : 'Полярная Сова';

  const isVictory = state.phase === 'victory';
  const stage1Lit = state.cache1Verified || isVictory;
  const stage2Lit = state.cache2Verified || isVictory;
  const stage3Lit = state.puzzleVerified || isVictory;
  const stage4Lit = isVictory;

  const status1: ConstellationStatus = stage1Lit
    ? 'lit'
    : state.phase === 'cache1'
      ? 'active'
      : 'locked';

  const status2: ConstellationStatus = stage2Lit
    ? 'lit'
    : state.phase === 'cache2'
      ? 'active'
      : 'locked';

  const status3: ConstellationStatus = stage3Lit
    ? 'lit'
    : state.phase === 'cache3'
      ? 'active'
      : 'locked';

  const status4: ConstellationStatus = stage4Lit
    ? 'lit'
    : state.phase === 'cache3' && state.puzzleVerified
      ? 'active'
      : 'locked';

  return [
    {
      id: 'steel',
      index: 1,
      name: 'Сплетение Стали',
      stageTitle: 'Этап 1 · Стальные чары',
      description: stage1Lit
        ? 'Головоломки расцеплены и подтверждены Магическим Оком!'
        : state.phase === 'cache1'
          ? state.wireHintLevel > 0
            ? `Ищите свёрток и расцепите металл (открыто подсказок Букли: ${state.wireHintLevel} из 2).`
            : 'Найдите металлический свёрток, расцепите детали и покажите их Магическому Оку.'
          : 'Первая звезда пути Хранительниц.',
      status: status1,
      verified: stage1Lit,
      x: 56,
      y: 102,
      companions: [
        { x: 32, y: 66, r: 2.1 },
        { x: 80, y: 74, r: 2.3 },
        { x: 46, y: 132, r: 1.9 },
      ],
      edges: [
        [0, -1],
        [-1, 1],
        [0, 1],
        [-1, 2],
      ],
    },
    {
      id: 'chameleon',
      index: 2,
      name: 'Палитра Хамелеона',
      stageTitle: 'Этап 2 · Волшебная шкатулка',
      description: stage2Lit
        ? 'Шкатулка раскрашена красками-хамелеонами — чары с крышки сняты!'
        : state.phase === 'cache2'
          ? 'Разукрасьте шкатулку красками-хамелеонами и покажите её Магическому Оку, прежде чем открыть крышку.'
          : 'Откроется после подтверждения Стальных чар.',
      status: status2,
      verified: stage2Lit,
      x: 162,
      y: 62,
      companions: [
        { x: 136, y: 40, r: 2.2 },
        { x: 186, y: 36, r: 2.0 },
        { x: 184, y: 92, r: 2.2 },
        { x: 134, y: 84, r: 1.9 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
        [0, -1],
        [-1, 2],
      ],
    },
    {
      id: 'patronus',
      index: 3,
      name: isFox ? 'Хвост Лисы' : 'Крыло Совы',
      stageTitle: `Этап 3 · Пазл (${patronusAnimalLabel})`,
      description: stage3Lit
        ? 'Деревянный пазл полностью собран! Произнесите «Экспекто Патронум!»'
        : state.phase === 'cache3'
          ? `Вставьте перья и детали из шкатулки в деревянную основу и соберите пазл (${patronusAnimalLabel}).`
          : 'Откроется после шкатулки хамелеонов.',
      status: status3,
      verified: stage3Lit,
      x: 268,
      y: 94,
      companions: [
        { x: 242, y: 66, r: 2.2 },
        { x: 294, y: 64, r: 2.4 },
        { x: 306, y: 112, r: 2.0 },
        { x: 248, y: 124, r: 1.9 },
      ],
      edges: [
        [0, -1],
        [-1, 1],
        [1, 2],
        [-1, 3],
      ],
    },
    {
      id: 'crown',
      index: 4,
      name: 'Полярная Корона',
      stageTitle: 'Финал · Орден Хранителей',
      description: stage4Lit
        ? 'Все 4 созвездия зажжены! Патронус пробудился, и открыт главный Тайник №4!'
        : status4 === 'active'
          ? 'Пазл проверен! Введите «Экспекто Патронум!» или нажмите кнопку пробуждения!'
          : 'Финальная звезда под северным сиянием — откроет главный подарок.',
      status: status4,
      verified: stage4Lit,
      x: 368,
      y: 44,
      companions: [
        { x: 344, y: 60, r: 2.1 },
        { x: 368, y: 18, r: 2.6 },
        { x: 394, y: 60, r: 2.1 },
        { x: 382, y: 86, r: 1.9 },
      ],
      edges: [
        [0, -1],
        [-1, 2],
        [-1, 1],
        [2, 3],
      ],
    },
  ];
}

export function getActiveConstellationIndex(nodes: ConstellationNode[]): 1 | 2 | 3 | 4 {
  const active = nodes.find((n) => n.status === 'active');
  if (active) return active.index;
  const lastLit = [...nodes].reverse().find((n) => n.status === 'lit');
  return lastLit ? lastLit.index : 1;
}
