export type PatronusAnimal = 'fox' | 'owl';

export type QualityMode = 'auto' | 'balance' | 'cinema';

export type CameraFocus = 'hall' | 'room';

export type VisionStage =
  | 'metal_puzzle'
  | 'painted_casket'
  | 'assembled_puzzle';

export interface PotionPalette {
  id: string;
  label: string;
  primaryHex: number;
  secondaryHex: number;
  glowHex: number;
}

export const POTION_PALETTES: PotionPalette[] = [
  {
    id: 'emerald',
    label: 'Изумруд Феликс',
    primaryHex: 0x0f766e,
    secondaryHex: 0x2dd4bf,
    glowHex: 0x34d399,
  },
  {
    id: 'sapphire',
    label: 'Лунный сапфир',
    primaryHex: 0x0369a1,
    secondaryHex: 0x7dd3fc,
    glowHex: 0x38bdf8,
  },
  {
    id: 'amethyst',
    label: 'Аметист-хамелеон',
    primaryHex: 0x6d28d9,
    secondaryHex: 0xc084fc,
    glowHex: 0xa78bfa,
  },
  {
    id: 'gold',
    label: 'Жидкое золото',
    primaryHex: 0xb45309,
    secondaryHex: 0xfde68a,
    glowHex: 0xfbbf24,
  },
];

export const PORTRAIT_STAGE_LINES: Record<
  'portal' | 'cache1' | 'cache2' | 'cache3' | 'victory',
  string
> = {
  portal:
    'Ага, юные волшебницы Милана и Настя! Я сэр Финеас, хранитель Выручай-комнаты! Пока старая Шляпа испытывает вас словом «Люмос», загляните и к моему волшебному котлу.',
  cache1:
    'Браво! В этой нише веками прячутся редкие диковинки Хогвартса. Не торопитесь с проволочными головоломками — поверните детали под лёгким углом, и сталь сама поддастся!',
  cache2:
    'О-о, время красок-хамелеонов! Нажмите на наш котёл зелий, чтобы увидеть, как переливаются магические цвета, а потом покажите Магическому Оку свою раскрашенную шкатулку!',
  cache3:
    'Почти у цели, сёстры! Вы уже добрались до самой Выручай-комнаты. Сложите все перья вашей Совы в деревянный пазл, и Обсерватория озарится серебряным Патронусом!',
  victory:
    'Великолепная работа, Хранительницы! Шляпа, котёл и весь Хогвартс гордятся вами. Шалость поистине удалась!',
};

export interface Chapter2Config {
  startPassword: string;
  patronusAnimal: PatronusAnimal;
  winterSnow?: boolean;
  cache1Text: string;
  cache2Text: string;
  cache3Text: string;
  cache4Text: string;
}

export const CHAPTER2_CONFIG_STORAGE_KEY = 'hogwarts_quest_ch2_config_v4';

export const PARENT_BYPASS_CODE = '934';

export const CAFE_HAT_SPEECH =
  'Хм-м… Милана и Настя… Вы побывали на выставке в Минске и прикоснулись к древнему волшебству. Но тайна Хогвартса ещё ждёт вас дома! Запомните простое волшебное слово «Люмос» и откройте Звёздную обсерваторию.';

export const PORTAL_HAT_GREETING_SPEECH =
  'Хм-м… Добро пожаловать в Библиотеку Звёздной обсерватории, Милана и Настя! Я — старая Распределительная шляпа Хогвартса. Впереди вас ждут три тайные звезды: стальная головоломка, волшебная шкатулка и ваш серебристый Патронус Сова. Назовите простое слово «Люмос» — и приключение начнётся!';

export const HAT_FROST_GREETING_SPEECH =
  'Ух-х… Милана и Настя! Вы уже аж три дня забыли про ваше задание — и пазл всё ещё не сложен! Я тут на своём столе уже совсем замёрз… Смотрите вокруг — аж снег пошёл! Давайте скорее беритесь за дело, отогреем обсерваторию вашим волшебством!';

export const DEFAULT_CHAPTER2_CONFIG: Chapter2Config = {
  startPassword: 'ЛЮМОС',
  patronusAnimal: 'owl',
  winterSnow: true,
  cache1Text:
    'Тайник №1: Свёрток со стальными чарами спрятан в том краю дома, где рождаются ароматы и вкусная магия! Ищите не среди тарелок и не в ледяном царстве, а в заветном уголке старшей мастерицы сладких чудес — там, где дремлют десятки диковинных мелочей и фигурные ключики, вырезающие звёзды и сказки из мягкого облака теста…',
  cache2Text:
    'Тайник №2: Пора покинуть царство ароматов! Следующую находку Букля унесла за дверцы личной сокровищницы самой юной ученицы Хогвартса — туда, где бок о бок живут свитки знаний, цветные палочки для письма и сотня любопытных находок. Там ждёт белая шкатулка с красками-хамелеонами — не открывайте крышку, пока не раскрасите её и не покажете Магическому Оку!',
  cache3Text:
    'Тайник №3: Внутри шкатулки спрятаны недостающие перья вашей Совы! А основа деревянного пазла скрывается в настоящей домашней Выручай-комнате — в том самом загадочном хранилище за дверцами, где мирно соседствует всё, что обязано там жить, и таинственные вещи, которым там вроде бы совсем не место! Вставьте детали и соберите Сову целиком!',
  cache4Text:
    'Тайник №4: Шалость удалась! Главный подарок ждёт вас в той самой зоне, где вы сегодня видели Распределительную шляпу! Идите прямо к тому месту, где она вам открылась, внимательно осмотритесь вокруг — и ваш главный сюрприз сразу найдётся!',
};

const PREVIOUS_DEFAULT_CACHE4_TEXT =
  'Тайник №4: Шалость удалась! Карта тайн закрывается, а в реальном мире вас уже ждёт главный подарок «Шалость удалась!». Проверьте тайник там, где сегодня колдовала остроконечная шляпа, — или громко произнесите «Шалость удалась!» главным волшебникам семьи, чтобы получить свою награду!';

export const HEDWIG_WIRE_PUZZLE_HINTS: { level1: string; level2: string } = {
  level1:
    'Подсказка Букли (1 из 2): Не гните проволоку силой — в каждой головоломке есть маленькое узкое место или зазор у колечка. Покрутите две части под углом друг к другу, словно ищете потайную дверцу.',
  level2:
    'Подсказка Букли (2 из 2): Поверните одну деталь на 90 градусов и проведите её кончик вдоль выемки на второй детали, как ключик в замочной скважине. Когда обе головоломки расцепятся, разложите детали рядом на белом листе перед Волшебным Оком!',
};

export const GUARDIAN_INITIATION_TEXT =
  'Именем Звёздной обсерватории и древней магии северного сияния! Милана и Настя, вы распутали стальные чары, оживили красками шкатулку и пробудили своего серебристого Патронуса. Отныне вы — настоящие Хранительницы тайн! Шалость удалась — заберите именной диплом и откройте главный подарок!';

export function normalizeSecretCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/Ё/g, 'Е')
    .replace(/[\s\-_—]+/g, '');
}

export function loadChapter2Config(): Chapter2Config {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_CHAPTER2_CONFIG };
  }
  try {
    const raw = window.localStorage.getItem(CHAPTER2_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CHAPTER2_CONFIG };
    const parsed = JSON.parse(raw) as Partial<Chapter2Config>;
    const rawSavedPass = (parsed.startPassword ?? '').trim();
    const migratedPassword =
      !rawSavedPass || normalizeSecretCode(rawSavedPass) === 'МИНСК934'
        ? DEFAULT_CHAPTER2_CONFIG.startPassword
        : rawSavedPass;
    const rawCache4 = (parsed.cache4Text ?? '').trim();
    const migratedCache4 =
      !rawCache4 || rawCache4 === PREVIOUS_DEFAULT_CACHE4_TEXT
        ? DEFAULT_CHAPTER2_CONFIG.cache4Text
        : rawCache4;

    return {
      startPassword: migratedPassword,
      patronusAnimal: parsed.patronusAnimal === 'fox' ? 'fox' : 'owl',
      winterSnow: parsed.winterSnow !== false,
      cache1Text:
        (parsed.cache1Text ?? '').trim() || DEFAULT_CHAPTER2_CONFIG.cache1Text,
      cache2Text:
        (parsed.cache2Text ?? '').trim() || DEFAULT_CHAPTER2_CONFIG.cache2Text,
      cache3Text:
        (parsed.cache3Text ?? '').trim() || DEFAULT_CHAPTER2_CONFIG.cache3Text,
      cache4Text: migratedCache4,
    };
  } catch {
    return { ...DEFAULT_CHAPTER2_CONFIG };
  }
}

export function saveChapter2Config(config: Chapter2Config): Chapter2Config {
  const sanitized: Chapter2Config = {
    startPassword:
      config.startPassword.trim() || DEFAULT_CHAPTER2_CONFIG.startPassword,
    patronusAnimal: config.patronusAnimal === 'fox' ? 'fox' : 'owl',
    winterSnow: config.winterSnow !== false,
    cache1Text: config.cache1Text.trim() || DEFAULT_CHAPTER2_CONFIG.cache1Text,
    cache2Text: config.cache2Text.trim() || DEFAULT_CHAPTER2_CONFIG.cache2Text,
    cache3Text: config.cache3Text.trim() || DEFAULT_CHAPTER2_CONFIG.cache3Text,
    cache4Text: config.cache4Text.trim() || DEFAULT_CHAPTER2_CONFIG.cache4Text,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        CHAPTER2_CONFIG_STORAGE_KEY,
        JSON.stringify(sanitized),
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  return sanitized;
}
