import type { GamePhase } from './rules';
import type { VoicePersona } from '../services/aiClient';

/**
 * Interactive 3D Hogwarts plot cameo events supported in the Observatory
 * & Room of Requirement (Dobby with Sock of Freedom, Golden Snitch,
 * Peeves the Poltergeist, and Flying Owl Mail with Crimson Letter).
 */
export type StoryEventKind =
  | 'dobby'
  | 'golden_snitch'
  | 'peeves'
  | 'owl_letter';

export interface StoryProgressState {
  housePoints: number;
  dobbyFoundCount: number;
  snitchCaughtCount: number;
  peevesBanishedCount: number;
  owlLettersOpenedCount: number;
}

export interface CrimsonOwlLetter {
  title: string;
  sender: string;
  body: string;
  speechText: string;
  persona: VoicePersona;
}

export interface StoryInteractionOutcome {
  nextState: StoryProgressState;
  pointsAwarded: number;
  title: string;
  body: string;
  speechText: string;
  persona: VoicePersona;
  letter?: CrimsonOwlLetter;
}

export function createInitialStoryProgress(): StoryProgressState {
  return {
    housePoints: 0,
    dobbyFoundCount: 0,
    snitchCaughtCount: 0,
    peevesBanishedCount: 0,
    owlLettersOpenedCount: 0,
  };
}

export function getEligibleStoryEvents(phase: GamePhase): StoryEventKind[] {
  switch (phase) {
    case 'portal':
      return ['dobby', 'golden_snitch'];
    case 'cache1':
    case 'cache2':
    case 'cache3':
      return ['dobby', 'owl_letter', 'golden_snitch', 'peeves'];
    case 'victory':
      return ['golden_snitch', 'dobby', 'owl_letter'];
    case 'cafe_minsk':
      return [];
  }
}

export function pickNextStoryEvent(
  phase: GamePhase,
  lastEvent: StoryEventKind | null,
  cycleIndex: number,
): StoryEventKind | null {
  const pool = getEligibleStoryEvents(phase);
  if (pool.length === 0) return null;
  if (pool.length === 1) return pool[0];

  const startIdx = Math.abs(Math.floor(cycleIndex)) % pool.length;
  const candidate = pool[startIdx];
  if (candidate !== lastEvent) return candidate;
  return pool[(startIdx + 1) % pool.length];
}

const DOBBY_HINTS_BY_PHASE: Record<GamePhase, string[]> = {
  portal: [
    'Тсс! Добби ничего не говорил… но шёпотом: Шляпа помнит светлое слово ЛЮМОС!',
    'Добби подарили полосатый носок свободы! Нажмите на Шляпу или произнесите пароль входа.',
  ],
  cache1: [
    'Тсс! Добби видел стальные проволочки у первого тайника — покрутите их бережно, и откроется секрет!',
    'Сэр Добби клянется своим носком: Букля уже знает подсказку, если головоломка упрямится!',
  ],
  cache2: [
    'Ой! Добби чуть не опрокинул котёл хамелеонов! Ищите расписную шкатулку с узорами — она где-то рядом!',
    'Добби шепчет Милане и Насте: попробуйте перемешать эликсир в котле — он приносит удачу!',
  ],
  cache3: [
    'Тсс! Добби сам собирал кусочки пазла на небе — последний тайник уже почти светится, держите кадр ровно!',
    'Свободный эльф гордится сёстрами! Соберите волшебный узор целиком и покажите его Магическому Оку!',
  ],
  victory: [
    'Милана и Настя победили! Добби хлопает ушами и дарит вам салют от всей кухни Хогвартса!',
  ],
  cafe_minsk: ['Ура! Волшебство продолжается!'],
};

const OWL_LETTERS_BY_PHASE: Record<GamePhase, CrimsonOwlLetter[]> = {
  portal: [
    {
      title: 'Алое письмо · От совы Букли',
      sender: 'Полуночная почта Хогвартса',
      body: 'Дорогие Милана и Настя! Ночное небо обсерватории открыто для смелых волшебниц. Прошепчите заклинание входа, чтобы зажечь созвездия.',
      speechText:
        'Дорогие Милана и Настя! Откройте портал заклинанием Люмос, и звёзды зажгут ваш путь.',
      persona: 'owl',
    },
  ],
  cache1: [
    {
      title: 'Алый конверт · Первый ключ башни',
      sender: 'Профессор МакГонагалл',
      body: 'Милана и Настя, первое испытание проверяет терпение рук. Соедините стальные грани головоломки и покажите их Магическому Оку!',
      speechText:
        'Милана и Настя, терпение и внимательность откроют первый стальной тайник. Удачи в башне!',
      persona: 'owl',
    },
  ],
  cache2: [
    {
      title: 'Алый конверт · Тайна хамелеонов',
      sender: 'От хранителей Выручай-комнаты',
      body: 'Шкатулка хамелеонов хранит тёплые краски магии. Когда раскроете её, не забудьте загадать оттенок эликсира в волшебном котле!',
      speechText:
        'Милана и Настя! Шкатулка хамелеонов уже ждёт вас. Раскройте её узоры перед Магическим Оком!',
      persona: 'owl',
    },
  ],
  cache3: [
    {
      title: 'Алый конверт · Почти у вершины!',
      sender: 'Альбус Дамблдор · Тайное послание',
      body: 'Юные хранительницы! Остался последний шаг до пробуждения вашего Патронуса. Сложите пазл вместе — сила двух сестёр зажжёт весь купол!',
      speechText:
        'Милана и Настя, остался последний шаг! Сила двух сестёр пробудит сияющего Патронуса!',
      persona: 'hat',
    },
  ],
  victory: [
    {
      title: 'Почётная алая грамота совиной почты',
      sender: 'Директорская сова · Хогвартс',
      body: 'Официально удостоверяется: Милана и Настя прошли все испытания Полуночной башни с блеском и отвагой!',
      speechText:
        'Совиная почта поздравляет Милану и Настю с блестящей победой в Полуночной башне!',
      persona: 'owl',
    },
  ],
  cafe_minsk: [
    {
      title: 'Письмо с дороги',
      sender: 'Совиная почта',
      body: 'Счастливого продолжения приключений!',
      speechText: 'Счастливого продолжения приключений!',
      persona: 'owl',
    },
  ],
};

export function recordDobbyCatch(
  state: StoryProgressState,
  phase: GamePhase,
): StoryInteractionOutcome {
  const pointsAwarded = 50;
  const nextCount = state.dobbyFoundCount + 1;
  const hints = DOBBY_HINTS_BY_PHASE[phase] ?? DOBBY_HINTS_BY_PHASE.cache1;
  const hint = hints[(nextCount - 1) % hints.length];
  const nextState: StoryProgressState = {
    ...state,
    housePoints: state.housePoints + pointsAwarded,
    dobbyFoundCount: nextCount,
  };

  return {
    nextState,
    pointsAwarded,
    title: `Добби с носком свободы · +${pointsAwarded} очков`,
    body: `${hint} (Всего очков: ${nextState.housePoints})`,
    speechText: hint,
    persona: 'narrator',
  };
}

export function recordSnitchCatch(
  state: StoryProgressState,
): StoryInteractionOutcome {
  const pointsAwarded = 100;
  const nextCount = state.snitchCaughtCount + 1;
  const nextState: StoryProgressState = {
    ...state,
    housePoints: state.housePoints + pointsAwarded,
    snitchCaughtCount: nextCount,
  };

  const body =
    nextCount === 1
      ? `Невероятная реакция! Крылатый ключ Дедала пойман! +${pointsAwarded} очков Милане и Насте (Всего: ${nextState.housePoints}).`
      : `Крылатый ключ Дедала пойман уже ${nextCount}-й раз! +${pointsAwarded} очков в копилку сестёр (Всего: ${nextState.housePoints}).`;

  return {
    nextState,
    pointsAwarded,
    title: `Крылатый ключ Дедала пойман! · +${pointsAwarded} очков`,
    body,
    speechText:
      'Браво, Милана и Настя! Зачарованный крылатый ключ пойман! Сто очков за невероятную ловкость!',
    persona: 'hat',
  };
}

export function recordPeevesBanish(
  state: StoryProgressState,
): StoryInteractionOutcome {
  const pointsAwarded = 40;
  const nextCount = state.peevesBanishedCount + 1;
  const nextState: StoryProgressState = {
    ...state,
    housePoints: state.housePoints + pointsAwarded,
    peevesBanishedCount: nextCount,
  };

  const line =
    'Наконец-то этот несносный полтергейст Пивз убрался от моей рамы! Благодарю вас, юные леди — свечи снова горят ровно.';

  return {
    nextState,
    pointsAwarded,
    title: `Пивз прогнан! · +${pointsAwarded} очков`,
    body: `${line} (Всего очков: ${nextState.housePoints})`,
    speechText: line,
    persona: 'portrait',
  };
}

export function recordOwlLetterOpen(
  state: StoryProgressState,
  phase: GamePhase,
): StoryInteractionOutcome {
  const pointsAwarded = 30;
  const nextCount = state.owlLettersOpenedCount + 1;
  const letters = OWL_LETTERS_BY_PHASE[phase] ?? OWL_LETTERS_BY_PHASE.cache1;
  const letter = letters[(nextCount - 1) % letters.length];
  const nextState: StoryProgressState = {
    ...state,
    housePoints: state.housePoints + pointsAwarded,
    owlLettersOpenedCount: nextCount,
  };

  return {
    nextState,
    pointsAwarded,
    title: `${letter.title} · +${pointsAwarded} очков`,
    body: letter.body,
    speechText: letter.speechText,
    persona: letter.persona,
    letter,
  };
}

export interface LivingTheatreLine {
  persona: VoicePersona;
  speakerLabel: string;
  tone: 'gold' | 'potion';
  text: string;
}

export interface LivingTheatreScene {
  id: string;
  lines: LivingTheatreLine[];
}

export const LIVING_THEATRE_SCENES: Record<
  'portal' | 'cache1' | 'cache2' | 'cache3' | 'victory',
  LivingTheatreScene[]
> = {
  portal: [
    {
      id: 'portal-frost-hat-pig',
      lines: [
        {
          persona: 'hat',
          speakerLabel: 'Замёрзшая Шляпа',
          tone: 'potion',
          text: 'Ух-х… Милана и Настя! Вы уже аж три дня забыли про ваше задание — и пазл всё ещё не сложен! Я тут уже совсем замёрз… Смотрите вокруг — аж снег пошёл!',
        },
        {
          persona: 'pigman',
          speakerLabel: 'Свинья-страж у ворот',
          tone: 'gold',
          text: 'Брр-хрю! И правда снежинки кружатся у Гоблинских ворот! Скорее вводите слово Люмос, сёстры — отогреем башню магией!',
        },
      ],
    },
    {
      id: 'portal-pig-hat',
      lines: [
        {
          persona: 'pigman',
          speakerLabel: 'Свинья-страж у ворот',
          tone: 'gold',
          text: 'Хрю-кхм! Шляпа, смотри-ка — Милана и Настя уже на пороге обсерватории, а крылатый ключ так и кружит у замка!',
        },
        {
          persona: 'hat',
          speakerLabel: 'Распределительная шляпа',
          tone: 'gold',
          text: 'Терпение, страж ворот! Как только сёстры произнесут светлое слово Люмос, звёздный купол сам раскроет тайники.',
        },
      ],
    },
    {
      id: 'portal-portrait-owl',
      lines: [
        {
          persona: 'portrait',
          speakerLabel: 'Сэр Финеас · Выручай-комната',
          tone: 'gold',
          text: 'Юные волшебницы, пока вы готовитесь войти, загляните в мой котёл зелий или нажмите на пробегающего Добби!',
        },
        {
          persona: 'owl',
          speakerLabel: 'Сова Букля',
          tone: 'potion',
          text: 'Ух-ух! Милана и Настя, я уже принесла первое совиное благословение. Введите пароль «Люмос» и в путь!',
        },
      ],
    },
  ],
  cache1: [
    {
      id: 'cache1-frost-hat-owl',
      lines: [
        {
          persona: 'hat',
          speakerLabel: 'Замёрзшая Шляпа',
          tone: 'potion',
          text: 'Апчхи-хм! Три дня ждал вас в этой холодной башне — даже снег в зале пошёл! Давайте скорее собирать тайники и пазл, чтобы стало тепло!',
        },
        {
          persona: 'owl',
          speakerLabel: 'Сова Букля',
          tone: 'gold',
          text: 'Ух-ух! Не зябни, Шляпа! Милана и Настя уже взялись за первый тайник — я держу подсказки наготове!',
        },
      ],
    },
    {
      id: 'cache1-pig-owl',
      lines: [
        {
          persona: 'pigman',
          speakerLabel: 'Свинья-страж у ворот',
          tone: 'gold',
          text: 'Шагаю туда-сюда у гоблинских ворот… Эй, Милана и Настя! Стальные проволочки в первом тайнике любят хитрый поворот без силы.',
        },
        {
          persona: 'owl',
          speakerLabel: 'Сова Букля',
          tone: 'potion',
          text: 'Верно, страж! А если сталь заупрямится, я всегда держу наготове подсказку крылатой почты.',
        },
      ],
    },
    {
      id: 'cache1-portrait-hat',
      lines: [
        {
          persona: 'portrait',
          speakerLabel: 'Сэр Финеас · Выручай-комната',
          tone: 'gold',
          text: 'Чувствуете, как звёздная пыль кружится под куполом? Это магия первого созвездия ждёт вашей находки!',
        },
        {
          persona: 'hat',
          speakerLabel: 'Распределительная шляпа',
          tone: 'gold',
          text: 'Когда распутаете стальные чары, покажите их Магическому Оку — и путь ко второму чуду откроется.',
        },
      ],
    },
  ],
  cache2: [
    {
      id: 'cache2-frost-hat-portrait',
      lines: [
        {
          persona: 'hat',
          speakerLabel: 'Замёрзшая Шляпа',
          tone: 'potion',
          text: 'Брр… Милана и Настя, три дня без вашего волшебства — вот снег и посыпался! Сэр Финеас, подогрейте-ка котёл зелий, пока сёстры несут шкатулку!',
        },
        {
          persona: 'portrait',
          speakerLabel: 'Сэр Финеас · Выручай-комната',
          tone: 'gold',
          text: 'Уже раздуваю угольки под котлом! Но весь снег растает лишь тогда, когда сёстры раскрасят шкатулку и сложат пазл!',
        },
      ],
    },
    {
      id: 'cache2-portrait-pig',
      lines: [
        {
          persona: 'portrait',
          speakerLabel: 'Сэр Финеас · Выручай-комната',
          tone: 'potion',
          text: 'Осторожнее с котлом, хамелеоны просыпаются! Милана и Настя, какой оттенок эликсира выберете следующим?',
        },
        {
          persona: 'pigman',
          speakerLabel: 'Свинья-страж у ворот',
          tone: 'gold',
          text: 'Хрю-ого! Отсюда видно, как переливается зелье! Но шкатулку хамелеонов всё равно придётся показать Магическому Оку!',
        },
      ],
    },
    {
      id: 'cache2-owl-hat',
      lines: [
        {
          persona: 'owl',
          speakerLabel: 'Сова Букля',
          tone: 'gold',
          text: 'Крылатый ключ у ворот уже нетерпеливо звенит! Осталось совсем немного до третьей звезды.',
        },
        {
          persona: 'hat',
          speakerLabel: 'Распределительная шляпа',
          tone: 'gold',
          text: 'Раскрасьте белую шкатулку с выдумкой, сёстры — волшебство любит смелые краски!',
        },
      ],
    },
  ],
  cache3: [
    {
      id: 'cache3-frost-hat-pig',
      lines: [
        {
          persona: 'hat',
          speakerLabel: 'Замёрзшая Шляпа',
          tone: 'potion',
          text: 'Ух-х… Вы уже аж три дня забыли про ваш пазл! Я тут на своём столе совсем замёрз — смотрите, аж снег пошёл! Скорее собирайте узор, и тепло вернётся!',
        },
        {
          persona: 'pigman',
          speakerLabel: 'Свинья-страж у ворот',
          tone: 'gold',
          text: 'Брр-хрю! Мои копытца уже в снегу! Как только покажете собранный пазл Оку, ключ откроет ворота и зажжётся тёплый Патронус!',
        },
      ],
    },
    {
      id: 'cache3-pig-hat',
      lines: [
        {
          persona: 'pigman',
          speakerLabel: 'Свинья-страж у ворот',
          tone: 'potion',
          text: 'Тревога, тревога, добрая тревога! Крылатый ключ уже примеривается к замку Гоблинских ворот! Собирайте пазл скорее!',
        },
        {
          persona: 'hat',
          speakerLabel: 'Распределительная шляпа',
          tone: 'gold',
          text: 'Почти у вершины, Милана и Настя! Как только Магическое Око увидит ваш собранный пазл, древний замок отворится!',
        },
      ],
    },
    {
      id: 'cache3-owl-portrait',
      lines: [
        {
          persona: 'owl',
          speakerLabel: 'Сова Букля',
          tone: 'potion',
          text: 'Все созвездия дрожат в предвкушении! Сила двух сестёр вот-вот разбудит сияющего Патронуса.',
        },
        {
          persona: 'portrait',
          speakerLabel: 'Сэр Финеас · Выручай-комната',
          tone: 'gold',
          text: 'Соедините последнее пёрышко в узоре — и весь Хогвартс зааплодирует вам!',
        },
      ],
    },
  ],
  victory: [
    {
      id: 'victory-pig-hat',
      lines: [
        {
          persona: 'pigman',
          speakerLabel: 'Свинья-страж у ворот',
          tone: 'potion',
          text: 'Хрю-браво!! Я так и знал, что Милана и Настя отопрут гоблинский замок! Патронус сияет над всем залом!',
        },
        {
          persona: 'hat',
          speakerLabel: 'Распределительная шляпа',
          tone: 'gold',
          text: 'Шалость поистине удалась! Запускайте звёздные фейерверки и скорее ищите главный подарок!',
        },
      ],
    },
    {
      id: 'victory-owl-portrait',
      lines: [
        {
          persona: 'owl',
          speakerLabel: 'Сова Букля',
          tone: 'gold',
          text: 'Ух-ух, ура! Нажимайте прямо в звёздное небо для салюта или перечитайте наградной диплом!',
        },
        {
          persona: 'portrait',
          speakerLabel: 'Сэр Финеас · Выручай-комната',
          tone: 'potion',
          text: 'Моё почтение, юные хранительницы тайн! Этот вечер запомнят все портреты Хогвартса!',
        },
      ],
    },
  ],
};

export const PIGMAN_CLICK_LINES: Record<
  'portal' | 'cache1' | 'cache2' | 'cache3' | 'victory',
  string[]
> = {
  portal: [
    'Хрю-кхм! Я страж гоблинских ворот! Назовите слово Люмос у Шляпы, чтобы пройти к тайникам.',
    'Видишь, как бронзовый ключ кружит над моей головой? Он откроет замок только после третьего испытания!',
  ],
  cache1: [
    'Охраняю Гоблинские ворота и днём и ночью! Пройдёте все три испытания — ключ сам откроет замок!',
    'Хрю-хм! По секрету: если поймать крылатый ключ в воздухе нажатием, он принесёт вам сто очков факультету!',
  ],
  cache2: [
    'Патрулирую левое крыло обсерватории! Шкатулка хамелеонов ждёт ваших красок, Милана и Настя!',
    'Только не шумите перед воротами… хотя для двух таких смелых волшебниц я даже посторонюсь!',
  ],
  cache3: [
    'Ворота открываются лишь тому, кто разгадает третий звёздный пазл! Крылатый ключ уже наготове!',
    'Хрю-волнуюсь! Ещё одно испытание — и этот древний замок щёлкнет на ваших глазах!',
  ],
  victory: [
    'Ворота распахнулись! Милана и Настя — настоящие волшебницы, сам гоблинский ключ вас послушался!',
    'Хрю-ура! Страж гоблинских ворот отдаёт честь Хранительницам Полуночной башни!',
  ],
};

export const HAT_CLICK_LINES: Record<
  'portal' | 'cache1' | 'cache2' | 'cache3' | 'victory',
  string[]
> = {
  portal: [
    'Ух-х… Милана и Настя! Вы уже аж три дня забыли про ваше задание — и пазл всё ещё не сложен! Я тут совсем замёрз… Смотрите, аж снег пошёл! Входите поскорее словом Люмос!',
    'Хм-м… Добро пожаловать, Милана и Настя! Назовите слово «Люмос» — и обсерватория откроет первый тайник!',
    'Вижу в вас отвагу, смекалку и дружное сердце сестёр! Смелее входите в портал!',
  ],
  cache1: [
    'Ух-х, я тут уже три дня мёрзну — смотрите, аж снег пошёл! Скорее распутывайте стальные детали, чтобы согреть обсерваторию!',
    'Первое созвездие испытывает ловкость пальцев! Крутите стальные детали бережно — магия не любит спешки.',
    'Помните: крылатый ключ у ворот, Добби и Букля всегда рады помочь вам в обсерватории!',
  ],
  cache2: [
    'Брр… Вы уже три дня про квест забывали, вот снег и закружился! Поскорее раскрасьте шкатулку и покажите Оку!',
    'Вторая звезда сияет для художниц! Разбудите краски шкатулки и помешайте котёл в Выручай-комнате.',
    'Хм-м… чую волшебные переливы хамелеонов! Покажите раскрашенную шкатулку Магическому Оку.',
  ],
  cache3: [
    'Ух-х… Милана и Настя! Вы уже аж три дня забыли про ваше задание — и пазл ещё не собран! Я тут совсем замёрз… Смотрите, аж снег пошёл! Сложите пазл поскорее!',
    'Последний шаг, юные волшебницы! Сложите деревянный пазл целиком, и Гоблинские ворота распахнутся!',
    'Сила двух сестёр уже разбудила крылатый ключ — покажите собранный узор Оку!',
  ],
  victory: [
    'Хм-м… Снег растаял от вашего волшебства! Великолепная победа, Милана и Настя — Патронус греет весь зал!',
    'Шалость удалась на славу! Не забудьте заглянуть за главным подарком у самой Шляпы!',
  ],
};

