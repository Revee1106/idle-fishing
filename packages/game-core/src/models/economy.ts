import type { CoreApi } from '@idle-fishing/contracts';
import { invalidArgument } from '../faults.ts';
import { mulNatByMultiplier, natFromBigInt, natToBigInt } from '../math/nat.ts';
import { configFault, finiteResult, nonnegative, positive, proportion, requiredDef } from './invariants.ts';

export const salePrice: CoreApi['salePrice'] = (fish, config) => {
  if (!fish || !Number.isSafeInteger(fish.weightG) || fish.weightG <= 0) {
    throw invalidArgument('sale weight must be a positive safe integer in grams');
  }
  const species = requiredDef(config.species, fish.speciesId, 'fish pricing species');
  const color = species.colors.find(({ id }) => id === fish.colorId);
  if (!color) throw configFault(`missing fish pricing color: ${fish.colorId}`);

  // Historical fish keep their original gram weight when current bands change.
  const price = species.price;
  const reference = positive(price.referenceG ?? species.referenceG, 'price reference weight');
  const exponent = finiteResult(price.weightExponent, 'price weight exponent');
  const relativeWeight = finiteResult(fish.weightG / reference, 'price relative weight');
  const power = finiteResult(Math.pow(relativeWeight, exponent), 'price weight power');
  const multiplier = finiteResult(power * nonnegative(color.priceMultiplier, 'color price multiplier'), 'sale multiplier');
  const amount = natToBigInt(mulNatByMultiplier(price.baseGold, multiplier));
  const minimum = natToBigInt(config.economy.minSaleGold);
  return natFromBigInt(amount < minimum ? minimum : amount);
};

export const resetCost: CoreApi['resetCost'] = (paidResets, config) => {
  let remaining = natToBigInt(paidResets);
  const { resetInitialGold, resetCapGold, resetMultiplier } = config.economy;
  let cost = natToBigInt(resetInitialGold);
  const cap = natToBigInt(resetCapGold);
  if (!Number.isSafeInteger(resetMultiplier) || resetMultiplier < 2) throw configFault('invalid reset multiplier');
  if (cost > cap) throw configFault('reset cap is below the initial cost');
  if (cost === 0n) return '0';

  const multiplier = BigInt(resetMultiplier);
  while (remaining > 0n && cost < cap) {
    cost *= multiplier;
    remaining--;
  }
  return natFromBigInt(cost < cap ? cost : cap);
};

export const replenishQuote: CoreApi['replenishQuote'] = (balance, reserve, stock, unit, batch, limit) => {
  const spendable = natToBigInt(balance) - natToBigInt(reserve);
  const space = natToBigInt(limit) - natToBigInt(stock);
  const unitGold = natToBigInt(unit);
  if (unitGold === 0n) throw invalidArgument('replenish unit price must be positive');
  // The caller validates its configurable maxBatch and supplies effective capacity.
  if (!Number.isSafeInteger(batch) || batch < 1) throw invalidArgument('replenish batch must be a positive safe integer');
  if (spendable <= 0n || space <= 0n) return { quantity: '0', cost: '0' };

  let quantity = spendable / unitGold;
  const batchLimit = BigInt(batch);
  if (quantity > batchLimit) quantity = batchLimit;
  if (quantity > space) quantity = space;
  return { quantity: natFromBigInt(quantity), cost: natFromBigInt(quantity * unitGold) };
};

export const offlineGold: CoreApi['offlineGold'] = (acc, config) => {
  const net = natToBigInt(acc.newFishAutoSaleGold) - natToBigInt(acc.consumedBaitReferenceGold);
  const eligible = natFromBigInt(net > 0n ? net : 0n);
  const rate = proportion(config.ads.goldRate, 'offline gold rate');
  const reward = natToBigInt(mulNatByMultiplier(eligible, rate));
  const cap = natToBigInt(config.ads.goldCap);
  return { eligible, reward: natFromBigInt(reward < cap ? reward : cap) };
};
