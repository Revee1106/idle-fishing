import assert from 'node:assert/strict';
import type { Command, PublicFish, ReadApi, Selection, Stats } from '@idle-fishing/contracts';
import { unwrap } from '../fixed.ts';
import type { Player } from './domain.ts';
import type { Evidence } from './observation.ts';

export const strategyVersion = 's2a.1';
export const attributes = ['strength', 'skill', 'agility', 'perception', 'luck'] as const;
export const strategyNames = ['balanced', ...attributes, 'economy', 'leveling', 'collection'] as const;
export type Strategy = typeof strategyNames[number];
export type Overflow = 'STOP' | 'SELL';
export type Warehouse = 'W30' | 'WUP';
const reservoir = 'region.reservoir';
const normalRods = ['rod.bamboo', 'rod.stream', 'rod.leisure', 'rod.heavy', 'rod.surf', 'rod.deep'];
const nextTier = new Map([['wh.30', ['wh.60', '250']], ['wh.60', ['wh.120', '1000']], ['wh.120', ['wh.240', '4000']]]);
const lexical = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

const targets = {
  strength: { order: ['line.stretch', 'rod.leisure', 'line.braid', 'rod.heavy'], rod: 'rod.heavy', line: 'line.braid', position: 'pos.r4' },
  skill: { order: ['line.stretch', 'rod.leisure', 'line.braid', 'rod.deep'], rod: 'rod.deep', line: 'line.braid', position: 'pos.r4' },
  agility: { order: ['line.stretch', 'line.carbon', 'rod.surf'], rod: 'rod.surf', line: 'line.carbon', position: 'pos.r5' },
  perception: { order: ['line.stretch', 'rod.leisure', 'rod.deep'], rod: 'rod.deep', line: 'line.stretch', position: 'pos.r4' },
  luck: { order: ['line.stretch', 'rod.leisure'], rod: 'rod.leisure', line: 'line.stretch', position: 'pos.r3' },
};
const dynamicOrder = ['line.stretch', 'rod.leisure', 'line.carbon', 'rod.deep', 'rod.surf', 'line.braid', 'rod.heavy'];

export function allocation(strategy: Strategy, amount: string, previous: Stats): Stats {
  const points: Stats = { strength: '0', skill: '0', agility: '0', perception: '0', luck: '0' };
  if (strategy in points) {
    points[strategy as keyof Stats] = amount;
    return points;
  }
  const current = attributes.reduce((sum, name) => sum + BigInt(previous[name]), 0n);
  const total = BigInt(amount);
  for (const [index, name] of attributes.entries()) {
    const offset = (BigInt(index) - current % 5n + 5n) % 5n;
    points[name] = (total / 5n + (offset < total % 5n ? 1n : 0n)).toString();
  }
  return points;
}

export function warehouseFish(read: ReadApi) {
  const found: PublicFish[] = [];
  let cursor: string | undefined;
  do {
    const page = unwrap(read.fish({ owner: { kind: 'WAREHOUSE' }, limit: 50, cursor, sort: 'TIME_DESC' }), 'warehouse page');
    found.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  return found.sort((a, b) => a.catchAt - b.catchAt || lexical(a.id, b.id));
}

export function saleBatches(fish: PublicFish[]) {
  const eligible = fish.filter(item => !item.manualLocked && !item.protected && BigInt(item.saleGold) > 0n);
  return Array.from({ length: Math.ceil(eligible.length / 20) }, (_, index) => eligible.slice(index * 20, index * 20 + 20));
}

export function selectionKey(selection: Selection) {
  return [selection.positionId, selection.rodId, selection.lineId, selection.baitId].join('|');
}

export interface Performance {
  activeMs: bigint;
  terminals: number;
  xp: bigint;
  cash: bigint;
  collection: bigint;
  lastLogin: number;
}
export type History = ReadonlyMap<string, Performance>;
const empty: Performance = { activeMs: 0n, terminals: 0, xp: 0n, cash: 0n, collection: 0n, lastLogin: -1 };

export function action(read: ReadApi, history: History, strategy: 'economy' | 'leveling' | 'collection',
  login: number, previous?: Selection): Selection {
  const current = read.fishing().selection;
  const catalog = read.equipmentCatalog();
  const rods = catalog.filter(item => item.kind === 'ROD' && item.owned && item.eligible && normalRods.includes(item.id));
  const lines = catalog.filter(item => item.kind === 'LINE' && item.owned && item.eligible);
  const prices = new Map(read.offers().map(item => [item.item.id, BigInt(item.price)]));
  const choices = new Map([[selectionKey(current), current]]);
  for (const region of read.regions().filter(item => item.unlocked)) {
    for (const position of region.positions) {
      const options = rods.flatMap(rod => lines.map(line => ({
        pick: { regionId: region.id, positionId: position.id, rodId: rod.id, lineId: line.id, baitId: 'bait.free' },
        cost: (prices.get(rod.id) ?? 0n) + (prices.get(line.id) ?? 0n),
      }))).filter(option => read.admission(option.pick).allowed);
      options.sort((a, b) => a.cost === b.cost ? lexical(selectionKey(a.pick), selectionKey(b.pick)) : a.cost < b.cost ? -1 : 1);
      if (options.length) choices.set(selectionKey(options[0].pick), options[0].pick);
    }
  }
  const choicesByKey = [...choices.keys()].sort(lexical);
  const recorded = (key: string) => history.get(key) ?? empty;
  const sampled = (key: string) => recorded(key).terminals >= 3 || recorded(key).activeMs >= 120_000n;
  if (previous && choices.has(selectionKey(previous)) && !sampled(selectionKey(previous))) return previous;
  const unexplored = choicesByKey.find(key => !sampled(key));
  if (unexplored) return choices.get(unexplored)!;
  if (login > 0 && login % 4 === 0) {
    choicesByKey.sort((a, b) => recorded(a).lastLogin - recorded(b).lastLogin || lexical(a, b));
    return choices.get(choicesByKey[0])!;
  }
  const metric = strategy === 'economy' ? 'cash' : strategy === 'leveling' ? 'xp' : 'collection';
  choicesByKey.sort((a, b) => {
    const x = recorded(a);
    const y = recorded(b);
    if (x.activeMs === 0n && y.activeMs > 0n) return 1;
    if (y.activeMs === 0n && x.activeMs > 0n) return -1;
    const difference = y[metric] * x.activeMs - x[metric] * y.activeMs;
    if (difference !== 0n) return difference < 0n ? -1 : 1;
    if (a === selectionKey(current)) return -1;
    if (b === selectionKey(current)) return 1;
    return lexical(a, b);
  });
  return choices.get(choicesByKey[0])!;
}

export function playerStrategy(player: Player, strategy: Strategy, overflow: Overflow, warehouse: Warehouse,
  history: History, write: Evidence) {
  const { read } = player.app;
  let previous = '';
  let widened = false;
  let reachedCapacity = false;
  let movedToReservoir = false;
  let chosen: Selection | undefined;
  let choseThisLogin = false;
  let aquariumThisLogin = false;
  const blocked = new Set<string>();

  async function send(command: Command, legalRejections: readonly string[] = []) {
    const result = await player.dispatch(command);
    if (!result.ok && legalRejections.includes(result.error.code)) {
      write({ kind: 'strategy-rejection', command, error: result.error.code });
      return false;
    }
    unwrap(result, 'strategy ' + command.type);
    return true;
  }
  async function select(pick: Selection) {
    const current = read.fishing().selection;
    if (selectionKey(pick) === selectionKey(current) || !read.admission(pick).allowed) return;
    if (pick.regionId === current.regionId) await send({ type: 'CHANGE_SELECTION', selection: pick });
    else await send({ type: 'CHANGE_REGION', regionId: pick.regionId, selection: pick });
  }
  async function buy(item: string) {
    const offer = read.offers().find(r => r.item.id === item);
    return !!offer && !offer.owned && offer.eligible && offer.canAfford &&
      await send({ type: 'BUY', offerId: offer.id, quantity: '1' });
  }
  function visible() {
    const player = read.player();
    const fish = read.inventory();
    const fishing = read.fishing();
    return [player.gold, player.level, player.unspent, fish.count, fish.pending?.id,
      fishing.phase === 'PAUSED' || fishing.phase === 'IDLE' ? fishing.phase : '', fishing.pauseReason,
      read.statistics().counts.successes].join('|');
  }
  return async (login: number, first: boolean) => {
    assert.equal(read.commandMetadata().runState, 'RUNNING');
    if (first) {
      widened = false;
      reachedCapacity = false;
      choseThisLogin = false;
      aquariumThisLogin = false;
      blocked.clear();
      if (login === 0 && overflow === 'SELL') {
        const policies = read.policies();
        await send({ type: 'SET_POLICIES', policies: { ...policies, overflow: 'SELL_NEW',
          retain: [{ id: 's2.first-color', enabled: true, predicate: { type: 'FIRST_COLOR' } }] } });
      }
    } else if (visible() === previous) return;

    const initial = read.inventory();
    const pause = read.fishing().pauseReason;
    reachedCapacity ||= 5 * initial.count >= 4 * initial.capacity || pause === 'WAREHOUSE_FULL' || pause === 'PENDING_FISH';
    const fish = warehouseFish(read);
    for (const batch of saleBatches(fish)) {
      await send({ type: 'SELL_FISH', fishIds: batch.map(item => item.id), confirmProtected: false });
    }
    const protectedFish = fish.filter(item => !item.manualLocked && item.protected);
    if (initial.pending && !initial.pending.manualLocked) protectedFish.push(initial.pending);
    protectedFish.sort((a, b) => a.catchAt - b.catchAt || lexical(a.id, b.id));
    for (const item of protectedFish) {
      if (blocked.has(item.id)) continue;
      let handled = false;
      const tanks = read.tanks().sort((a, b) => a.slot - b.slot || lexical(a.id, b.id));
      for (const tank of tanks) {
        if (BigInt(tank.usedSpace) >= BigInt(tank.totalSpace)) continue;
        handled = await send({ type: 'MOVE_FISH', fishId: item.id, destination: { kind: 'TANK', tankId: tank.id } },
          ['TANK_FULL', 'TANK_INCOMPATIBLE']);
        if (handled) break;
      }
      if (!handled && strategy !== 'collection') {
        handled = await send({ type: 'SELL_FISH', fishIds: [item.id], confirmProtected: true }, ['FISH_PROTECTED']);
        if (handled) write({ kind: 'protected-sale', id: item.id, owner: item.owner });
      }
      if (!handled) blocked.add(item.id);
    }
    const view = read.player();
    if (view.unspent !== '0') await send({ type: 'ALLOCATE', points: allocation(strategy, view.unspent, view.allocated) });
    const streamBought = await buy('rod.stream');
    if (streamBought) await select({ ...read.fishing().selection, rodId: 'rod.stream' });
    const region = read.regions().find(item => item.id === reservoir);
    let unlocked = region?.unlocked ?? false;
    if (read.inventory().rods.includes('rod.stream') && region?.eligible && !unlocked &&
        BigInt(read.player().level) >= 8n && BigInt(read.player().gold) >= BigInt(region.cost)) {
      unlocked = await send({ type: 'UNLOCK_REGION', regionId: reservoir });
    }
    const tier = nextTier.get(read.inventory().warehouseTierId);
    if (warehouse === 'WUP' && !widened && reachedCapacity && tier && read.inventory().rods.includes('rod.stream') &&
        BigInt(read.player().gold) >= BigInt(tier[1]) + (unlocked ? 0n : 600n)) {
      widened = true;
      await send({ type: 'EXPAND_WAREHOUSE', tierId: tier[0] });
    }
    if (unlocked && !movedToReservoir) {
      await select({ ...read.fishing().selection, regionId: reservoir, positionId: 'pos.r1' });
      movedToReservoir = read.fishing().selection.regionId === reservoir;
    }
    if (unlocked && strategy !== 'balanced') {
      const target = targets[strategy as keyof typeof targets];
      const order = target?.order ?? dynamicOrder;
      const next = order.find(id => !read.offers().some(offer => offer.item.id === id && offer.owned));
      if (next) {
        const bought = await buy(next);
        if (bought && target) {
          await select({ ...read.fishing().selection,
            ...(next.startsWith('rod.') ? { rodId: next } : { lineId: next }) });
        }
      }
      if (target) {
        if (read.inventory().rods.includes(target.rod) && read.inventory().lines.includes(target.line)) {
          await select({ regionId: reservoir, positionId: target.position, rodId: target.rod, lineId: target.line, baitId: 'bait.free' });
        }
      } else if (!choseThisLogin) {
        chosen = action(read, history, strategy as 'economy' | 'leveling' | 'collection', login, chosen);
        choseThisLogin = true;
        await select(chosen);
        write({ kind: 'strategy-selection', strategy, login, selection: chosen });
      }
      if (strategy === 'collection' && blocked.size && !aquariumThisLogin) {
        const held = read.tanks().sort((a, b) => a.slot - b.slot)[0];
        const order = ['tank.small', 'tank.medium', 'tank.large', 'tank.xl'];
        const next = order[held ? order.indexOf(held.typeId) + 1 : 0];
        const config = read.tankCatalog().find(item => item.id === next && item.eligible);
        if (config && BigInt(read.player().gold) >= BigInt(config.priceGold) + BigInt(warehouse === 'WUP' ? tier?.[1] ?? '0' : '0')) {
          aquariumThisLogin = true;
          const ok = held
            ? await send({ type: 'UPGRADE_TANK', tankId: held.id, typeId: next }, ['TANK_INCOMPATIBLE', 'TANK_FULL', 'LOCKED'])
            : await send({ type: 'BUY_TANK', typeId: next, slot: 1 }, ['NO_TANK_SLOT', 'LOCKED']);
          if (ok) { blocked.clear(); previous = ''; }
        }
      }
    }
    const state = read.fishing();
    if (state.phase === 'PAUSED' && (state.pauseReason === 'PENDING_FISH' && !read.inventory().pending ||
        state.pauseReason === 'WAREHOUSE_FULL' && read.inventory().count < read.inventory().capacity)) {
      await send({ type: 'RESUME_FISHING' }, ['NO_CHANGE', 'WAREHOUSE_FULL', 'PENDING_FISH', 'NO_BAIT']);
    } else if (state.phase === 'IDLE' && !state.enabled) {
      await send({ type: 'START_FISHING' });
    }
    previous = visible();
  };
}
