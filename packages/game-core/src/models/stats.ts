import type { CoreApi, Stat } from '@idle-fishing/contracts';
import { invalidArgument } from '../faults.ts';
import { natFromBigInt, natToBigInt } from '../math/nat.ts';

export const effectiveStats: CoreApi['effectiveStats'] = (initial, allocated, rodBonus) => {
  if (!initial || !allocated || !rodBonus) throw invalidArgument('all three stat groups are required');
  const sum = (stat: Stat) =>
    natFromBigInt(natToBigInt(initial[stat]) + natToBigInt(allocated[stat]) + natToBigInt(rodBonus[stat]));
  return {
    strength: sum('strength'), skill: sum('skill'), agility: sum('agility'),
    perception: sum('perception'), luck: sum('luck'),
  };
};
