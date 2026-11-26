import test from 'node:test';
import assert from 'node:assert/strict';
import { getObservatoryAtmosphereProfile } from '../audio/magicAudio';
import {
  getActiveConstellationIndex,
  getConstellationNodes,
} from './constellations';
import {
  DEFAULT_CHAPTER2_CONFIG,
  PARENT_BYPASS_CODE,
} from './chapter2Data';
import { matchSpellText } from '../services/aiClient';
import {
  normalizeDeviceTiltParallax,
  normalizePointerParallax,
} from '../scene/stardustLayer';
import {
  createInitialStoryProgress,
  getEligibleStoryEvents,
  pickNextStoryEvent,
  recordDobbyCatch,
  recordOwlLetterOpen,
  recordPeevesBanish,
  recordSnitchCatch,
} from './storyEvents';
import {
  applyProgressSnapshot,
  awakenPatronusFinale,
  createInitialQuestState,
  createQuestStateAtStage,
  cyclePotionPalette,
  enterCafeMinskMode,
  formatElapsedTime,
  getBodyState,
  jumpToStage,
  markStageVerified,
  pickMoreProgressedSnapshot,
  proceedToNextStage,
  restartQuest,
  returnToPortal,
  revealWirePuzzleHint,
  sanitizeProgressSnapshot,
  setCameraFocus,
  setConfig,
  toProgressSnapshot,
  togglePause,
  unlockPortal,
  verifyPortalPassword,
} from './rules';
import { POTION_PALETTES } from './chapter2Data';

test('boots in Astral Portal phase by default or cafe_minsk when specified', () => {
  const initial = createInitialQuestState();
  assert.equal(initial.phase, 'portal');
  assert.equal(getBodyState(initial), 'title');

  const cafe = createInitialQuestState(DEFAULT_CHAPTER2_CONFIG, 'cafe_minsk');
  assert.equal(cafe.phase, 'cafe_minsk');
  assert.equal(getBodyState(cafe), 'title');
});

test('portal password verification normalizes spaces, dashes, LUMOS alias, and accepts parent bypass code', () => {
  assert.equal(
    verifyPortalPassword('люмос', DEFAULT_CHAPTER2_CONFIG.startPassword),
    true,
  );
  assert.equal(
    verifyPortalPassword('ЛЮМОС', DEFAULT_CHAPTER2_CONFIG.startPassword),
    true,
  );
  assert.equal(
    verifyPortalPassword('Lumos', DEFAULT_CHAPTER2_CONFIG.startPassword),
    true,
  );
  assert.equal(verifyPortalPassword(PARENT_BYPASS_CODE, 'ДРУГОЙ-КОД'), true);
  assert.equal(
    verifyPortalPassword('неверный', DEFAULT_CHAPTER2_CONFIG.startPassword),
    false,
  );
  assert.equal(
    verifyPortalPassword('', DEFAULT_CHAPTER2_CONFIG.startPassword),
    false,
  );
});

test('full autonomous progression verifies all 3 vision caches before Patronus finale', () => {
  let state = createInitialQuestState();
  state = setConfig(state, {
    ...DEFAULT_CHAPTER2_CONFIG,
    patronusAnimal: 'owl',
  });

  // Wrong password stays on portal
  const failed = unlockPortal(state, '111');
  assert.equal(failed.unlocked, false);
  assert.equal(failed.nextState.phase, 'portal');

  // Correct password enters Stage 1
  const unlocked = unlockPortal(state, 'люмос');
  assert.equal(unlocked.unlocked, true);
  state = unlocked.nextState;
  assert.equal(state.phase, 'cache1');
  assert.equal(getBodyState(state), 'playing');
  assert.equal(state.config.patronusAnimal, 'owl');

  // 2-level Hedwig wire hints
  assert.equal(state.wireHintLevel, 0);
  state = revealWirePuzzleHint(state);
  assert.equal(state.wireHintLevel, 1);
  state = revealWirePuzzleHint(state);
  assert.equal(state.wireHintLevel, 2);
  state = revealWirePuzzleHint(state);
  assert.equal(state.wireHintLevel, 2);

  // Stage transitions are blocked until vision check verifies each stage
  assert.equal(proceedToNextStage(state).phase, 'cache1');
  state = markStageVerified(state, 'metal_puzzle');
  assert.equal(state.cache1Verified, true);
  state = proceedToNextStage(state);
  assert.equal(state.phase, 'cache2');

  assert.equal(proceedToNextStage(state).phase, 'cache2');
  state = markStageVerified(state, 'painted_casket');
  assert.equal(state.cache2Verified, true);
  state = proceedToNextStage(state);
  assert.equal(state.phase, 'cache3');

  // Finale blocked until assembled puzzle verified
  assert.equal(awakenPatronusFinale(state).phase, 'cache3');
  state = markStageVerified(state, 'assembled_puzzle');
  assert.equal(state.puzzleVerified, true);
  state = awakenPatronusFinale(state);
  assert.equal(state.phase, 'victory');
  assert.equal(getBodyState(state), 'gameover');

  // Restarting returns cleanly to cache1 preserving config
  state = restartQuest(state);
  assert.equal(state.phase, 'cache1');
  assert.equal(state.config.patronusAnimal, 'owl');
  assert.equal(state.cache1Verified, false);

  // Returning to portal resets phase to portal
  state = returnToPortal(state);
  assert.equal(state.phase, 'portal');
  assert.equal(getBodyState(state), 'title');
});

test('pause, cafe mode, time formatting, and Patronus spell text matcher work reliably', () => {
  let state = unlockPortal(createInitialQuestState(), 'ЛЮМОС').nextState;
  state = togglePause(state, true);
  assert.equal(getBodyState(state), 'paused');
  assert.equal(revealWirePuzzleHint(state).wireHintLevel, 0);

  state = enterCafeMinskMode(state);
  assert.equal(state.phase, 'cafe_minsk');
  assert.equal(getBodyState(state), 'title');
  assert.equal(togglePause(state, true).paused, false);

  assert.equal(formatElapsedTime(125), '02:05');
  assert.equal(matchSpellText('Экспекто патронум!', ['patronus']), 'patronus');
  assert.equal(matchSpellText('Expecto Patronum', ['patronus']), 'patronus');
  assert.equal(matchSpellText('просто текст', ['patronus']), null);
});

test('progress snapshot round-trips, sanitizes corrupt values, and recovers Stage 3 cleanly', () => {
  let state = unlockPortal(createInitialQuestState(), 'ЛЮМОС').nextState;
  state = setCameraFocus(state, 'room');
  state = cyclePotionPalette(state);
  state = markStageVerified(state, 'metal_puzzle');
  state = proceedToNextStage(state);
  state = markStageVerified(state, 'painted_casket');
  state = proceedToNextStage(state);

  assert.equal(state.phase, 'cache3');
  assert.equal(state.cameraFocus, 'room');
  assert.equal(state.potionPaletteIndex, 1);

  const snap = toProgressSnapshot(state, '2026-11-20T22:00:00.000Z');
  const parsed = sanitizeProgressSnapshot(snap);
  assert.ok(parsed);
  assert.equal(parsed.phase, 'cache3');
  assert.equal(parsed.cache1Verified, true);
  assert.equal(parsed.cache2Verified, true);
  assert.equal(parsed.puzzleVerified, false);

  const restored = applyProgressSnapshot(createInitialQuestState(), parsed);
  assert.equal(restored.phase, 'cache3');
  assert.equal(restored.paused, false);
  assert.equal(restored.cameraFocus, 'room');
  assert.equal(restored.potionPaletteIndex, 1);

  // Cycling wraps around cleanly
  let wrapped = restored;
  for (let i = 0; i < POTION_PALETTES.length; i++) {
    wrapped = cyclePotionPalette(wrapped);
  }
  assert.equal(wrapped.potionPaletteIndex, restored.potionPaletteIndex);

  assert.equal(sanitizeProgressSnapshot({ phase: 'unknown' }), null);
});

test('pickMoreProgressedSnapshot selects furthest stage and respects newer server resetAt', () => {
  const stage2 = toProgressSnapshot(
    {
      ...createInitialQuestState(DEFAULT_CHAPTER2_CONFIG, 'cache2'),
      cache1Verified: true,
    },
    '2026-11-20T22:00:00.000Z',
  );
  const stage3 = toProgressSnapshot(
    {
      ...createInitialQuestState(DEFAULT_CHAPTER2_CONFIG, 'cache3'),
      cache1Verified: true,
      cache2Verified: true,
    },
    '2026-11-20T22:01:00.000Z',
  );

  // Higher stage wins regardless of order
  assert.equal(pickMoreProgressedSnapshot(stage2, stage3)?.phase, 'cache3');
  assert.equal(pickMoreProgressedSnapshot(stage3, stage2)?.phase, 'cache3');

  // If server recorded a newer explicit reset, stale local snapshot is discarded
  const discarded = pickMoreProgressedSnapshot(
    stage3,
    null,
    '2026-11-20T22:05:00.000Z',
  );
  assert.equal(discarded, null);
});

test('observatory atmosphere adapts wind, star shimmer, and clockwork ticking smoothly by stage', () => {
  const portal = getObservatoryAtmosphereProfile('portal', 'hall');
  const cache1 = getObservatoryAtmosphereProfile('cache1', 'hall');
  const cache2 = getObservatoryAtmosphereProfile('cache2', 'hall');
  const cache3 = getObservatoryAtmosphereProfile('cache3', 'hall');
  const victory = getObservatoryAtmosphereProfile('victory', 'hall');

  assert.ok(cache3.windGain > portal.windGain);
  assert.ok(cache3.clockIntervalMs < portal.clockIntervalMs);
  assert.ok(cache3.starShimmerGain > portal.starShimmerGain);
  assert.equal(victory.clockGain, 0);
  assert.ok(victory.starShimmerGain >= cache3.starShimmerGain);

  const shelteredRoom = getObservatoryAtmosphereProfile('cache2', 'room');
  assert.ok(shelteredRoom.windGain < cache2.windGain);
  assert.ok(shelteredRoom.windFilterHz < cache2.windFilterHz);
});

test('constellation progress map lights stars sequentially and adapts Patronus constellation label', () => {
  let state = unlockPortal(createInitialQuestState(), 'ЛЮМОС').nextState;

  let nodes = getConstellationNodes(state);
  assert.equal(nodes[0].status, 'active');
  assert.equal(nodes[1].status, 'locked');
  assert.equal(getActiveConstellationIndex(nodes), 1);

  state = markStageVerified(state, 'metal_puzzle');
  state = proceedToNextStage(state);
  nodes = getConstellationNodes(state);
  assert.equal(nodes[0].status, 'lit');
  assert.equal(nodes[1].status, 'active');
  assert.equal(getActiveConstellationIndex(nodes), 2);

  state = markStageVerified(state, 'painted_casket');
  state = proceedToNextStage(state);
  state = setConfig(state, { ...DEFAULT_CHAPTER2_CONFIG, patronusAnimal: 'fox' });
  nodes = getConstellationNodes(state);
  assert.equal(nodes[1].status, 'lit');
  assert.equal(nodes[2].status, 'active');
  assert.equal(nodes[2].name, 'Хвост Лисы');

  state = markStageVerified(state, 'assembled_puzzle');
  state = awakenPatronusFinale(state);
  nodes = getConstellationNodes(state);
  assert.equal(nodes.every((n) => n.status === 'lit'), true);
  assert.equal(getActiveConstellationIndex(nodes), 4);
});

test('entering directly at Stage 3 unlocks cache3, marks caches 1-2 verified, and lights constellations I-II', () => {
  const initial = createInitialQuestState();
  const { unlocked, nextState } = unlockPortal(initial, 'ЛЮМОС', 3);
  assert.equal(unlocked, true);
  assert.equal(nextState.phase, 'cache3');
  assert.equal(nextState.cache1Verified, true);
  assert.equal(nextState.cache2Verified, true);
  assert.equal(nextState.puzzleVerified, false);

  const nodes = getConstellationNodes(nextState);
  assert.equal(nodes[0].status, 'lit');
  assert.equal(nodes[1].status, 'lit');
  assert.equal(nodes[2].status, 'active');
  assert.equal(nodes[3].status, 'locked');

  // Jumping from Stage 1 directly to Stage 3 produces the same Stage 3 ready state
  const jumped = jumpToStage(
    createQuestStateAtStage(DEFAULT_CHAPTER2_CONFIG, 1),
    3,
  );
  assert.equal(jumped.phase, 'cache3');
  assert.equal(jumped.cache1Verified, true);
  assert.equal(jumped.cache2Verified, true);
  assert.equal(jumped.puzzleVerified, false);
});

test('stardust parallax normalizers clamp pointer and device orientation coordinates safely', () => {
  assert.deepEqual(normalizePointerParallax(500, 300, 1000, 600), {
    x: 0,
    y: 0,
  });
  assert.deepEqual(normalizePointerParallax(1200, -100, 1000, 600), {
    x: 1,
    y: 1,
  });
  assert.deepEqual(normalizePointerParallax(100, 100, 0, 0), { x: 0, y: 0 });

  assert.equal(normalizeDeviceTiltParallax(null, 45), null);
  assert.deepEqual(normalizeDeviceTiltParallax(0, 42), { x: 0, y: 0 });
  assert.deepEqual(normalizeDeviceTiltParallax(80, -40), { x: 1, y: -1 });
});

test('Hogwarts plot surprise events exclude footsteps and schedule/reward Dobby, Snitch, Peeves, and Owl Letter', () => {
  const portalPool = getEligibleStoryEvents('portal');
  assert.deepEqual(portalPool, ['dobby', 'golden_snitch']);

  const cachePool = getEligibleStoryEvents('cache2');
  assert.equal(cachePool.length, 4);
  assert.ok(cachePool.includes('dobby'));
  assert.ok(cachePool.includes('golden_snitch'));
  assert.ok(cachePool.includes('peeves'));
  assert.ok(cachePool.includes('owl_letter'));
  assert.equal(
    (cachePool as string[]).includes('marauders_footsteps'),
    false,
  );

  // Scheduler avoids immediate repeat
  const firstPick = pickNextStoryEvent('cache2', null, 0);
  assert.equal(firstPick, 'dobby');
  const secondPick = pickNextStoryEvent('cache2', 'dobby', 0);
  assert.notEqual(secondPick, 'dobby');

  let progress = createInitialStoryProgress();
  const dobbyOutcome = recordDobbyCatch(progress, 'cache1');
  progress = dobbyOutcome.nextState;
  assert.equal(dobbyOutcome.pointsAwarded, 50);
  assert.equal(progress.dobbyFoundCount, 1);

  const snitchOutcome = recordSnitchCatch(progress);
  progress = snitchOutcome.nextState;
  assert.equal(snitchOutcome.pointsAwarded, 100);
  assert.equal(progress.snitchCaughtCount, 1);

  const peevesOutcome = recordPeevesBanish(progress);
  progress = peevesOutcome.nextState;
  assert.equal(peevesOutcome.pointsAwarded, 40);
  assert.equal(progress.peevesBanishedCount, 1);
  assert.equal(peevesOutcome.persona, 'portrait');

  const letterOutcome = recordOwlLetterOpen(progress, 'cache3');
  progress = letterOutcome.nextState;
  assert.equal(letterOutcome.pointsAwarded, 30);
  assert.equal(progress.owlLettersOpenedCount, 1);
  assert.ok(letterOutcome.letter);
  assert.equal(progress.housePoints, 220);
});
