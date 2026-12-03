import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as models from '../../../packages/game-core/src/models/index.ts';
import { fault } from '../be-004/fixtures.ts';
import { validatePack } from '../be-004/release-validation.ts';
import { config, offlineAccumulator, plannedFish, rawConfig, speciesId } from './fixtures.ts';

test('M08-01 RELEASE price uses the current reference, color and actual historical grams', (t) => {
  const cfg = config();
  const fish = plannedFish(cfg);
  const before = structuredClone(fish);
  assert.equal(models.salePrice(fish, cfg), '300');

  const newer = config((raw) => {
    raw.version.configVersion = 'cfg.v0.3.1';
    raw.species[speciesId].price = { baseGold: '60', weightExponent: 0.5 };
  });
  assert.equal(models.salePrice(fish, newer), '180');
  assert.deepEqual(fish, before);

  const old = config((raw) => {
    const species = raw.species[speciesId];
    species.maxWeightG = 250;
    species.bands[5].maxG = 250;
  });
  const historical = plannedFish(old, 225);
  assert.equal(models.salePrice(historical, cfg), '450');
  t.diagnostic(JSON.stringify({ original: '300', current: '180', historicalWeight: 225, historicalPrice: '450' }));
});

test('M08-01 zero price multiplier, minimum price, large Nat and single final quantization', () => {
  const zero = config((raw) => { raw.species[speciesId].colors[1].priceMultiplier = 0; raw.economy.minSaleGold = '7'; });
  assert.equal(models.salePrice(plannedFish(zero), zero), '7');
  const huge = config((raw) => { raw.species[speciesId].price.baseGold = '9007199254740993123456789'; });
  assert.equal(models.salePrice(plannedFish(huge), huge), '54043195528445958740740734');
  const once = config((raw) => {
    raw.species[speciesId].price.baseGold = '1000000';
    raw.species[speciesId].colors[1].priceMultiplier = 0.50000026;
  });
  assert.equal(models.salePrice(plannedFish(once), once), '1000001');
});

test('M08-01 missing definitions, invalid weights and unsafe price factors fail explicitly', () => {
  const cfg = config();
  const fish = plannedFish(cfg);
  assert.throws(() => models.salePrice({ ...fish, speciesId: 'species.missing' }, cfg), fault('CONFIG_INVALID'));
  assert.throws(() => models.salePrice({ ...fish, colorId: 'color.missing' }, cfg), fault('CONFIG_INVALID'));
  for (const weightG of [0, 100.5, Number.POSITIVE_INFINITY]) {
    assert.throws(() => models.salePrice({ ...fish, weightG }, cfg), fault('INVALID_ARGUMENT'));
  }
  const species = cfg.species[speciesId];
  const overflow = { ...cfg, species: { ...cfg.species,
    [speciesId]: { ...species, price: { ...species.price, weightExponent: Number.MAX_VALUE } } } };
  assert.throws(() => models.salePrice(fish, overflow), fault('NUMERIC_LIMIT'));
  const nonquantizable = config((raw) => { raw.species[speciesId].colors[1].priceMultiplier = 1e13; });
  assert.throws(() => models.salePrice(fish, nonquantizable), fault('NUMERIC_LIMIT'));
});

test('M08-02 reset uses completed Nat count and stops at the cap even for enormous counts', { timeout: 1000 }, (t) => {
  const cfg = config();
  const counts = ['0', '1', '7', '100', '9'.repeat(160)];
  const costs = counts.map((count) => models.resetCost(count, cfg));
  assert.deepEqual(costs, ['1000', '2000', '100000', '100000', '100000']);
  const exact = config((raw) => { raw.economy.resetCapGold = raw.economy.resetInitialGold; });
  assert.equal(models.resetCost(counts[4], exact), '1000');
  const huge = config((raw) => {
    raw.economy.resetInitialGold = '9007199254740993';
    raw.economy.resetMultiplier = Number.MAX_SAFE_INTEGER;
    raw.economy.resetCapGold = '1000000000000000000000000000000000';
  });
  assert.equal(models.resetCost('1', huge), '81129638414606681695789005144063');
  assert.equal(models.resetCost(counts[4], huge), huge.economy.resetCapGold);
  t.diagnostic(JSON.stringify({ paidResets: counts, costs, exactBigIntOneReset: models.resetCost('1', huge) }));
});

test('M08-02 controlled zero reset fee terminates while the existing RELEASE gate rejects it', { timeout: 1000 }, (t) => {
  const raw = rawConfig();
  raw.economy.resetInitialGold = '0';
  const verdict = validatePack(raw);
  assert.equal(verdict.ok, false);
  assert.deepEqual(verdict.error.issues, [{
    path: '/config/economy/resetInitialGold', code: 'CFG09_RESET', severity: 'ERROR', message: 'reset initial gold must be positive',
  }]);
  const cfg = config();
  const injected = { ...cfg, economy: { ...cfg.economy, resetInitialGold: '0' } };
  assert.equal(models.resetCost('9'.repeat(160), injected), '0');
  t.diagnostic(JSON.stringify({ contentHash: raw.contentHash, release: verdict, controlledModelQuote: '0' }));
});

test('M08-02 invalid reset multiplier, cap and Nat input are rejected', () => {
  const cfg = config();
  assert.throws(() => models.resetCost('01', cfg), fault('INVALID_ARGUMENT'));
  for (const resetMultiplier of [1, 2.5, Number.MAX_SAFE_INTEGER + 1]) {
    const malformed = { ...cfg, economy: { ...cfg.economy, resetMultiplier } };
    assert.throws(() => models.resetCost('0', malformed), fault('CONFIG_INVALID'));
  }
  const malformed = { ...cfg, economy: { ...cfg.economy, resetCapGold: '999' } };
  assert.throws(() => models.resetCost('0', malformed), fault('CONFIG_INVALID'));
});

test('M08-03 quote respects reserve, available stock capacity and the caller’s effective ad limit', (t) => {
  const quote = models.replenishQuote;
  const cfg = config();
  const batch = cfg.inventory.maxBatch;
  const normal = quote('5000', '2000', '0', '20', batch, '200');
  const reservedStock = quote('5000', '2000', '0', '20', batch, '100');
  assert.deepEqual(normal, { quantity: '150', cost: '3000' });
  assert.deepEqual(reservedStock, { quantity: '100', cost: '2000' });
  assert.deepEqual(quote('2020', '2000', '0', '20', batch, '1'), { quantity: '1', cost: '20' });
  assert.deepEqual(quote('5000', '2000', '0', '20', 3, '200'), { quantity: '3', cost: '60' });
  const empty = { quantity: '0', cost: '0' };
  assert.deepEqual(quote('2019', '2000', '0', '20', batch, '100'), empty);
  assert.deepEqual(quote('2000', '2000', '0', '20', batch, '100'), empty);
  assert.deepEqual(quote('1999', '2000', '0', '20', batch, '100'), empty);
  assert.deepEqual(quote('5000', '2000', '100', '20', batch, '100'), empty);
  assert.deepEqual(quote('5000', '2000', '101', '20', batch, '100'), empty);
  t.diagnostic(JSON.stringify({ normal, reservedStock }));
});

test('M08-03 large inventory and balances are exact and invalid quote input faults', () => {
  const input = ['99999999999999999999999998', '9', '99999999999999999999999998',
    '1000000000000000000000000', 200, '100000000000000000000000000'] as const;
  assert.deepEqual(models.replenishQuote(...Object.freeze(input)), { quantity: '2', cost: '2000000000000000000000000' });
  for (const batch of [0, -1, 0.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => models.replenishQuote('10', '0', '0', '1', batch, '10'), fault('INVALID_ARGUMENT'));
  }
  assert.throws(() => models.replenishQuote('10', '0', '0', '0', 1, '10'), fault('INVALID_ARGUMENT'));
  assert.throws(() => models.replenishQuote('10', '0', '00', '1', 1, '10'), fault('INVALID_ARGUMENT'));
});

test('M08-04 only new auto-sale and consumed reference value determine the ad quote', (t) => {
  const cfg = config();
  const acc = offlineAccumulator();
  const before = structuredClone(acc);
  const result = models.offlineGold(acc, cfg);
  assert.deepEqual(result, { eligible: '3500', reward: '1000' });
  const netGold = (BigInt(acc.goldIn) - BigInt(acc.goldOut)).toString();
  assert.equal(netGold, '4300');
  assert.deepEqual(acc, before);

  const otherLedger = { ...acc, goldIn: '99999999999999', goldOut: '0', fishValueGold: '0', baitBought: {},
    xp: '99999999999999', attempts: '10', empty: '8' };
  assert.deepEqual(models.offlineGold(otherLedger, cfg), result);
  t.diagnostic(JSON.stringify({ adQuote: result, independentLedgerNetGold: netGold }));
});

test('M08-04 no income, reference cost, zero rate, cap boundaries and large Nat are exact', () => {
  const cfg = config();
  const acc = offlineAccumulator();
  const zero = { eligible: '0', reward: '0' };
  assert.deepEqual(models.offlineGold({ ...acc, newFishAutoSaleGold: '10' }, cfg), zero);
  assert.deepEqual(models.offlineGold({ ...acc, newFishAutoSaleGold: '0' }, cfg), zero);
  const noBaitSpend = { ...acc, goldOut: '0', baitBought: {} };
  assert.deepEqual(models.offlineGold(noBaitSpend, cfg), { eligible: '3500', reward: '1000' });
  const freeRef = { ...acc, consumedBaitReferenceGold: cfg.baits[cfg.initial.freeBaitId].referenceGold };
  assert.deepEqual(models.offlineGold(freeRef, cfg), { eligible: '6000', reward: '1000' });
  const zeroRate = config((raw) => { raw.ads.goldRate = 0; });
  assert.deepEqual(models.offlineGold(acc, zeroRate), { eligible: '3500', reward: '0' });

  assert.deepEqual(models.offlineGold({ ...acc, newFishAutoSaleGold: '4498' }, cfg), { eligible: '1998', reward: '999' });
  assert.deepEqual(models.offlineGold({ ...acc, newFishAutoSaleGold: '4499' }, cfg), { eligible: '1999', reward: '1000' });
  const large = config((raw) => { raw.ads.goldCap = '99999999999999999999999999999'; });
  const bigAcc = { ...acc, newFishAutoSaleGold: '9007199254740993123456790', consumedBaitReferenceGold: '1' };
  assert.deepEqual(models.offlineGold(bigAcc, large), { eligible: '9007199254740993123456789', reward: '4503599627370496561728395' });
  assert.throws(() => models.offlineGold({ ...acc, consumedBaitReferenceGold: '-1' }, cfg), fault('INVALID_ARGUMENT'));
});
