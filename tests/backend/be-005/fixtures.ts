import type { Attempt, CatchFlags, ConfigSnapshot, FightPlan, GameConfig, Nat, OfflineAccumulator, PlannedFish } from '@idle-fishing/contracts';
import { cast, configFixture, context, release } from '../be-004/fixtures.ts';

export const speciesId = 'species.carp';
export const noFlags: CatchFlags = Object.freeze({ firstSpecies: false, firstRegion: false, firstColor: false, newRecord: false });
export const allFlags: CatchFlags = Object.freeze({ firstSpecies: true, firstRegion: true, firstColor: true, newRecord: true });

export function rawConfig() {
  const raw = configFixture();
  const species = raw.species[speciesId];
  species.colors.push({ ...species.colors[0], id: 'gold', xpBonusRate: 0.1, priceMultiplier: 3 });
  species.xp = {
    ...species.xp, baseXp: '100', referenceG: 25, weightExponent: 0.5, weightMultiplier: { min: 0.3, max: 5 },
    firstSpeciesXp: '11', firstRegionXp: '13', firstColorXp: { gold: '17' },
  };
  species.price = { baseGold: '50', referenceG: 25, weightExponent: 0.5 };
  raw.growth = {
    ...raw.growth, nextLevelA: 100, nextLevelB: 1, failRatio: 0.2, failXpCap: '20', capabilityExponent: 1,
    recordRelativeThreshold: 0.01, recordAbsoluteThresholdG: 1, recordRewardXp: '19',
  };
  raw.inventory.maxBatch = 200;
  raw.ads.goldRate = 0.5;
  return raw;
}

export function config(alter?: (raw: GameConfig) => void) {
  const raw = rawConfig();
  alter?.(raw);
  return release(raw);
}

export function plannedFish(cfg: ConfigSnapshot, weightG = 100, colorId = 'gold'): PlannedFish {
  const band = cfg.species[speciesId].bands.find(({ minG, maxG }) => minG <= weightG && weightG <= maxG);
  if (!band) throw new Error('fixture weight has no configured band');
  return { id: 'fixture.fish', speciesId, populationId: 'population.pond.carp', weightG, grade: band.grade,
    colorId, biteAt: cfg.world.anchorRealMs, environment: context(cfg).environment };
}

// Controlled terminal facts. This fixture represents a finished attempt for the
// pure model and does not apply settlement or advance the fishing state machine.
export function terminal(cfg: ConfigSnapshot, fish = plannedFish(cfg), outcome: Attempt['outcome'] = 'SUCCESS'): Attempt {
  const fight: FightPlan = {
    totalWork: '100', baseWork: '40', extraWork: '60', physicalPass: true, successProbability: 0.4, cursor: 3,
    nodes: [{ id: 'sustain', work: '50', kind: 'SUSTAIN' }, { id: 'burst', work: '60', kind: 'BURST' },
      { id: 'complete', work: '100', kind: 'COMPLETE' }],
  };
  return { id: 'fixture.attempt', seq: '1', cast: cast(cfg), phase: 'SETTLING', activeElapsedMs: 1200,
    work: { done: '100', required: fight.totalWork, activeMs: 1000, emptyMs: 0 }, baitDebitKey: 'fixture.debit',
    fish, fight, outcome, settled: false };
}

export function failed(cfg: ConfigSnapshot, at: Nat = '80', total: Nat = '100') {
  const attempt = terminal(cfg, plannedFish(cfg), 'FAILURE');
  const fight: FightPlan = {
    totalWork: total, baseWork: total, extraWork: '0', physicalPass: true, successProbability: 0.4, cursor: 1,
    nodes: [{ id: 'hook', work: at, kind: 'HOOK', failure: 'HOOK' }, { id: 'complete', work: total, kind: 'COMPLETE' }],
  };
  return { ...attempt, failure: 'HOOK' as const, fight, work: { ...attempt.work, done: at, required: total } };
}

export function offlineAccumulator(): OfflineAccumulator {
  return {
    fishingMs: 2000, pausedMs: 0, lostMs: 0, attempts: '2', completedAttempts: '2', successes: '1',
    failures: { STRENGTH: '0', HOOK: '0', LINE_PHYSICAL: '0', ROD_PHYSICAL: '0', LINE_OPERATION: '0', ROD_OPERATION: '0' },
    empty: '1', replacement: '0', xp: '10', levels: '0', goldIn: '6300', goldOut: '2000',
    newFishAutoSaleGold: '6000', consumedBaitReferenceGold: '2500', fishValueGold: '987654',
    baitUsed: { 'bait.consumable': '250' }, baitBought: { 'bait.consumable': '100' }, baitOverflow: {},
    highlightArchiveIds: [], discoveryIds: [], achievementIds: [],
  };
}
