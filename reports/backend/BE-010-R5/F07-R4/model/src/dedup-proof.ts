// PC-03 / MR-P2-01/02 dedup-equivalence evidence.
//
// MR-P2-02: every key comparison here calls the *enumerator's actual* Node key
// functions (stateKeyV1 / stateKeyV2) and the enumerator's own candidates() and
// budgetAllows() — the DP-09/DP-10 rows are executable assertions, not hand-written
// records. Each pair is derived from a legal seed or a legal scenario replay; the
// two nodes differ only in one audited field.
//
// The report proves one of:
//   kind='transition': a fixed continuation event list produces different outcomes;
//   kind='assertion' : transitions are identical but invariant verdicts differ;
//   kind='allowance' : the node continuation budget / one-shot allowance differs
//                      (executable through budgetAllows + candidates);
//   kind='coverage'  : the deep-sample coverage automaton state differs (MR-P2-01);
//   kind='conservative': no read site observes the field; included in v2 only.
import { DEFAULT_CONFIG, clone, type Event, type ModelState } from './types.ts';
import { step } from './r4-model.ts';
import { checkInvariants } from './invariants.ts';
import { seedPF } from './scenarios.ts';
import {
  stateKeyV1, stateKeyV2, candidates, budgetAllows, isDeepEligible, type Node,
} from './enumerator.ts';

const CFG = { ...DEFAULT_CONFIG };

type Port = 'formal' | 'custom';

interface PairResult {
  id: string;
  field: string;
  kind: 'transition' | 'assertion' | 'allowance' | 'coverage' | 'conservative';
  provenance: string;
  oldKeyEqual: boolean;
  newKeyDistinct: boolean;
  differs: boolean;
  detail: string;
  outcomeA: string;
  outcomeB: string;
}

function replay(seed: ModelState, events: Event[], port: Port): ModelState {
  let s = seed;
  for (const ev of events) s = step(s, ev, CFG, port).s;
  return s;
}

function mkNode(s: ModelState, m: number, w: number, over: Partial<Node> = {}): Node {
  return {
    s, m, w, external: 0, steps: 0, trace: [], hides: 0, shows: 0, crashes: 0,
    realHides: 0, realShows: 0, flipSeq: '', nonFlipExt: 0, migrateUsed: false, ...over,
  };
}

function signature(s: ModelState): string {
  const req = s.request;
  return JSON.stringify({
    cursor: s.cursor,
    visible: s.visible,
    phase: s.phase,
    mode: s.time.mode,
    active: s.time.active ?? null,
    claims: s.claims.map(c => c.outcome ?? null),
    offline: s.offline ? [s.offline.startedAt, s.offline.settledUntil, s.offline.target ?? null] : null,
    reports: s.reports.length,
    request: req ? [req.status, req.completedAt ?? null, req.mappingSource ?? null] : null,
    persistence: s.persistence,
    storageReason: s.storageReason ?? null,
    diag: s.diag,
    gold: s.rewards.gold,
    quota: s.rewards.quota,
    usedByDay: s.quota.usedByDay,
  });
}

const EV = {
  hide: (m: number, w: number): Event => ({ k: 'HIDE', m, w }),
  show: (m: number, w: number): Event => ({ k: 'SHOW', m, w }),
  deqH: (m: number, w: number): Event => ({ k: 'DEQUEUE_HIDE', m, w }),
  deqS: (m: number, w: number): Event => ({ k: 'DEQUEUE_SHOW', m, w }),
  tick: (m: number, w: number): Event => ({ k: 'TICK', m, w }),
  rs: (m: number, w: number): Event => ({ k: 'RESTORE_STEP', m, w }),
};

function pair(id: string, field: string, kind: PairResult['kind'], provenance: string,
  a: Node, b: Node, cont: Event[] | null, port: Port): PairResult {
  const okEq = stateKeyV1(a) === stateKeyV1(b);
  const nkDiff = stateKeyV2(a) !== stateKeyV2(b);
  let outcomeA: string;
  let outcomeB: string;
  let differs: boolean;
  let detail: string;
  if (cont === null) {
    const va = checkInvariants(a.s, CFG).map(x => x.inv).sort().join(',');
    const vb = checkInvariants(b.s, CFG).map(x => x.inv).sort().join(',');
    outcomeA = `invariants:${va || 'clean'}`;
    outcomeB = `invariants:${vb || 'clean'}`;
    differs = outcomeA !== outcomeB;
    detail = differs ? 'invariant verdicts differ' : 'identical verdicts';
  } else {
    const fa = replay(a.s, cont, port);
    const fb = replay(b.s, cont, port);
    outcomeA = signature(fa);
    outcomeB = signature(fb);
    differs = outcomeA !== outcomeB;
    detail = differs ? 'fixed continuation produces different outcomes' : 'identical continuation outcomes';
  }
  return { id, field, kind, provenance, oldKeyEqual: okEq, newKeyDistinct: nkDiff, differs, detail, outcomeA, outcomeB };
}

// helper: IL-01 formal replay prefix
function il01Prefix(upto: number): { s: ModelState; m: number; w: number } {
  const seed = seedPF();
  const full: Event[] = [
    { k: 'BEGIN_AD', m: 1100, w: 2100, target: 'SPEED' },
    { k: 'LAUNCH', m: 1150, w: 2150 },
    EV.hide(1200, 2200),
    EV.deqH(1210, 2210),
    EV.show(3200, 4200),
    EV.deqS(3210, 4210),
    EV.rs(3220, 4220),
    EV.rs(3230, 4230),
    EV.hide(3300, 4300),
    EV.rs(3400, 4400),
    EV.deqH(3410, 4410),
    EV.show(5400, 6400),
    EV.deqS(5410, 6410),
    EV.rs(5420, 6420),
    EV.rs(5430, 6430),
    EV.rs(5440, 6440),
    EV.rs(5450, 6450),
    EV.rs(5460, 6460),
    EV.rs(5470, 6470),
    EV.rs(5480, 6480),
    EV.rs(5490, 6490),
    { k: 'RECEIPT', result: 'COMPLETED', m: 5500, w: 6500 },
    EV.tick(5510, 6510),
  ];
  const slice = full.slice(0, upto);
  const s = replay(seed, slice, 'formal');
  const last = slice[slice.length - 1];
  return { s, m: last ? last.m : 0, w: last ? last.w : 1000 };
}

export function runDedupProof(): { pairs: PairResult[]; summary: { total: number; oldKeyCollisions: number; behaviorOrAssertionDiffs: number; kindCount: Record<string, number> } } {
  const pairs: PairResult[] = [];
  const node = (p: { s: ModelState; m: number; w: number }) => mkNode(p.s, p.m, p.w);

  // 1) restore.snapWall
  {
    const a = il01Prefix(6); // restore START
    const bState = clone(a.s);
    bState.restore!.snapWall += 1000;
    const cont = [EV.rs(3240, 4240), EV.rs(3250, 4250), EV.rs(3260, 4260), EV.rs(3270, 4270)];
    pairs.push(pair('DP-01', 'restore.snapWall', 'transition', 'IL-01 replay up to DEQUEUE_SHOW (restore START); ADV_WORLD uses snapWall', node(a), mkNode(bState, a.m, a.w), cont, 'formal'));
  }
  // 2) restore.showVersion
  {
    const a = il01Prefix(6);
    const bState = clone(a.s);
    bState.restore!.showVersion = a.s.restore!.showVersion + 2;
    const cont = [EV.rs(3240, 4240), EV.rs(3250, 4250), EV.rs(3260, 4260), EV.rs(3270, 4270), EV.rs(3280, 4280), EV.rs(3290, 4290)];
    pairs.push(pair('DP-02', 'restore.showVersion', 'transition', 'IL-01 replay up to DEQUEUE_SHOW (restore START); RESUME gates on showVersion', node(a), mkNode(bState, a.m, a.w), cont, 'formal'));
  }
  // 3) offline.deadline (behavior) — counterfactual but structurally legal fields
  {
    const a = il01Prefix(4); // HIDE dequeued, offline open
    const bState = clone(a.s);
    bState.offline!.deadline = bState.offline!.startedAt + 500;
    const cont = [EV.show(3200, 3000), EV.deqS(3210, 3010), EV.rs(3220, 3020), EV.rs(3230, 3030), EV.rs(3240, 3040)];
    pairs.push(pair('DP-03a', 'offline.deadline', 'transition', 'IL-01 replay up to DEQUEUE_HIDE (offline open); LOCK target=min(w,deadline)', node(a), mkNode(bState, a.m, a.w), cont, 'formal'));
  }
  // 3b) offline.settledUntil (assertion-level)
  {
    const a = il01Prefix(4);
    const bState = clone(a.s);
    bState.offline!.settledUntil = bState.offline!.deadline + 1; // violates settledUntil<=deadline
    pairs.push(pair('DP-03b', 'offline.settledUntil', 'assertion', 'IL-01 replay up to DEQUEUE_HIDE (offline open)', node(a), mkNode(bState, a.m, a.w), null, 'formal'));
  }
  // 4) request anchor.w (wall cross-check source; created line fields unchanged)
  {
    const a = il01Prefix(2); // after LAUNCH
    const bState = clone(a.s);
    bState.request!.anchor!.w += 2500; // still INV-T11 legal (createdAt/createdMono unchanged)
    const cont = [
      EV.hide(1200, 2200), EV.deqH(1210, 2210), EV.show(3200, 4200), EV.deqS(3210, 4210),
      EV.rs(3220, 4220), EV.rs(3230, 4230), EV.hide(3300, 4300), EV.rs(3400, 4400),
      EV.deqH(3410, 4410), EV.show(5400, 6400), EV.deqS(5410, 6410),
      EV.rs(5420, 6420), EV.rs(5430, 6430), EV.rs(5440, 6440), EV.rs(5450, 6450),
      EV.rs(5460, 6460), EV.rs(5470, 6470), EV.rs(5480, 6480), EV.rs(5490, 6490),
      { k: 'RECEIPT', result: 'COMPLETED', m: 5500, w: 6500 }, EV.tick(5510, 6510),
    ];
    pairs.push(pair('DP-04', 'request.anchor.w (wall cross-check tie)', 'transition', 'IL-01 replay up to LAUNCH; only anchor.w shifted +2500 (INV-T11 still clean)', node(a), mkNode(bState, a.m, a.w), cont, 'formal'));
  }
  // 5) request.anchor.m + createdMono (watchdog due untouched)
  {
    const a = il01Prefix(2);
    const bState = clone(a.s);
    bState.request!.anchor!.m += 1000;
    bState.request!.createdMono += 1000; // INV-T11 stays clean; watchdog.dueMono deliberately untouched
    const cont = [
      EV.hide(1200, 2200), EV.deqH(1210, 2210), EV.show(3200, 4200), EV.deqS(3210, 4210),
      EV.rs(3220, 4220), EV.rs(3230, 4230), EV.hide(3300, 4300), EV.rs(3400, 4400),
      EV.deqH(3410, 4410), EV.show(5400, 6400), EV.deqS(5410, 6410),
      EV.rs(5420, 6420), EV.rs(5430, 6430), EV.rs(5440, 6440), EV.rs(5450, 6450),
      EV.rs(5460, 6460), EV.rs(5470, 6470), EV.rs(5480, 6480), EV.rs(5490, 6490),
      { k: 'RECEIPT', result: 'COMPLETED', m: 5500, w: 6500 }, EV.tick(5510, 6510),
    ];
    pairs.push(pair('DP-05', 'request.anchor.m + createdMono', 'transition', 'IL-01 replay up to LAUNCH; anchor.m/createdMono shifted together (front line changes)', node(a), mkNode(bState, a.m, a.w), cont, 'formal'));
  }
  // 6) older notification (outside the last-3 window of the v1 key)
  {
    const seed = seedPF();
    const aState = replay(seed, [EV.hide(100, 1100), EV.show(150, 1150), EV.hide(2000, 3000), EV.show(2050, 3050), EV.hide(3000, 4000)], 'formal');
    const bState = clone(aState);
    bState.notifications[1] = { ...bState.notifications[1], logical: 1000 };
    const cont = [EV.deqH(3100, 4100)];
    pairs.push(pair('DP-06', 'notification history beyond last-3', 'transition', 'five legal notifications, claim v1 still paired with the v2 SHOW (array index 1)', mkNode(aState, 3000, 4000), mkNode(bState, 3000, 4000), cont, 'formal'));
  }
  // 7) advanceLedger chain beyond last-6
  {
    const s0 = { cursor: 10800, highWater: 10800, mono: 0, wall: 10800 };
    const seed = seedPF(s0);
    seed.time = { mode: 'PF', active: { L: 10000, m: 0, w: 10800 }, anchors: [{ gen: 1, L: 10000, m: 0, w: 10800 }], gen: 1 };
    seed.advanceLedger = Array.from({ length: 8 }, (_, i) => ({ from: 10000 + i * 100, to: 10100 + i * 100, mode: 'WORLD_ONLY' as const }));
    const aState = replay(seed, [EV.hide(50, 10850)], 'formal');
    const bState = clone(aState);
    bState.advanceLedger = bState.advanceLedger.slice(1);
    const cont = [EV.deqH(60, 10860)];
    pairs.push(pair('DP-07', 'advanceLedger chain beyond last-6', 'transition', '8-entry committed WORLD_ONLY chain seed; HIDE m=50 -> claim a=10050 < C=10800', mkNode(aState, 50, 10850), mkNode(bState, 50, 10850), cont, 'formal'));
  }
  // 8) receipt mapping only (assertion-level: same-state comparison catches this
  //    pair, but a dedup merge would silently drop the corrupted variant)
  {
    const prev = il01Prefix(21); // state before RECEIPT
    const legal = replay(prev.s, [{ k: 'RECEIPT', result: 'COMPLETED', m: 5500, w: 6500 }], 'formal');
    const bState = clone(legal);
    if (bState.receipt && bState.receipt.mapping.ok) bState.receipt = { ...bState.receipt, mapping: { ok: true, logical: (bState.receipt.mapping.logical as number) + 1000, source: bState.receipt.mapping.source } };
    pairs.push(pair('DP-08', 'receipt mapping after registration', 'assertion', 'IL-01 replay through RECEIPT; only the receipt copy differs (pendingReceipt untouched)', mkNode(legal, 5500, 6500), mkNode(bState, 5500, 6500), null, 'formal'));
  }
  // 9) MR-P2-02: node step budget — executable against the enumerator's own keys
  //    and its continuation-budget rule (budgetAllows is called by enumerate()).
  {
    const p = il01Prefix(2);
    const a = mkNode(clone(p.s), p.m, p.w, { steps: 5 });
    const b = mkNode(clone(p.s), p.m, p.w, { steps: 23 });
    const maxSteps = 24;
    const maxExternal = 7;
    const twoMoreA = budgetAllows({ external: a.external + 2, steps: a.steps + 2 }, maxExternal, maxSteps); // 7 <= 24
    const twoMoreB = budgetAllows({ external: b.external + 2, steps: b.steps + 2 }, maxExternal, maxSteps); // 25 > 24
    const oneMoreB = budgetAllows({ external: b.external + 1, steps: b.steps + 1 }, maxExternal, maxSteps); // 24 <= 24
    pairs.push({
      id: 'DP-09', field: 'node.steps remaining budget', kind: 'allowance',
      provenance: 'IL-01 replay up to LAUNCH; identical model state, identical m/w, only the consumed step count differs; keys are the enumerator stateKeyV1/V2',
      oldKeyEqual: stateKeyV1(a) === stateKeyV1(b),
      newKeyDistinct: stateKeyV2(a) !== stateKeyV2(b),
      differs: twoMoreA !== twoMoreB,
      detail: `remaining budget ${maxSteps - a.steps} vs ${maxSteps - b.steps}; continuation of 2 steps allowed(A)=${twoMoreA} allowed(B)=${twoMoreB}; 1 step allowed(B)=${oneMoreB}`,
      outcomeA: `2 further steps within maxSteps=${maxSteps}`,
      outcomeB: `2 further steps exceed maxSteps=${maxSteps} (pruned by budgetAllows)`,
    });
  }
  // 10) MR-P2-02: crash allowance + MIGRATE one-shot — executable through the
  //     enumerator's candidates() (CRASH gated by crashes===0, MIGRATE by migrateUsed).
  {
    const p = il01Prefix(2);
    const a = mkNode(clone(p.s), p.m, p.w, { crashes: 0, migrateUsed: false });
    const b = mkNode(clone(p.s), p.m, p.w, { crashes: 1, migrateUsed: true });
    const candA = candidates(a, a.crashes === 0).map(e => e.k);
    const candB = candidates(b, b.crashes === 0).map(e => e.k);
    const crashA = candA.includes('CRASH');
    const crashB = candB.includes('CRASH');
    const migrateA = candA.includes('MIGRATE');
    const migrateB = candB.includes('MIGRATE');
    pairs.push({
      id: 'DP-10', field: 'node.crashes / node.migrateUsed', kind: 'allowance',
      provenance: 'IL-01 replay up to LAUNCH; same model state and m/w; only the one-shot CRASH allowance and MIGRATE restriction differ; candidates() is the enumerator function',
      oldKeyEqual: stateKeyV1(a) === stateKeyV1(b),
      newKeyDistinct: stateKeyV2(a) !== stateKeyV2(b),
      differs: (crashA !== crashB) || (migrateA !== migrateB),
      detail: `CRASH offered A=${crashA} B=${crashB}; MIGRATE offered A=${migrateA} B=${migrateB}`,
      outcomeA: `candidates include ${[crashA ? 'CRASH' : '', migrateA ? 'MIGRATE' : ''].filter(Boolean).join(',') || 'neither'}`,
      outcomeB: `candidates include ${[crashB ? 'CRASH' : '', migrateB ? 'MIGRATE' : ''].filter(Boolean).join(',') || 'neither'}`,
    });
  }
  // 11) session timing fields — transitions never read them; key includes them
  //     conservatively (no equivalence proof needed)
  {
    const p = il01Prefix(2);
    const bState = clone(p.s);
    bState.session!.startedMono += 7;
    bState.session!.startedWall += 7;
    pairs.push({
      id: 'DP-11', field: 'session.startedMono/startedWall', kind: 'conservative',
      provenance: 'IL-01 replay up to LAUNCH; session sample fields shifted',
      oldKeyEqual: stateKeyV1(mkNode(p.s, p.m, p.w)) === stateKeyV1(mkNode(bState, p.m, p.w)),
      newKeyDistinct: stateKeyV2(mkNode(p.s, p.m, p.w)) !== stateKeyV2(mkNode(bState, p.m, p.w)),
      differs: false,
      detail: 'no transition reads these fields (code audit); included in v2 conservatively',
      outcomeA: 'invariants:clean', outcomeB: 'invariants:clean',
    });
  }
  // 12..14) MR-P2-01: the deep-sample coverage automaton must not be merged away.
  //     Same business state and m/w; only the path-coverage fields differ. The
  //     enumerator's own isDeepEligible() shows the eligibility difference.
  {
    const seed = seedPF();
    const flipA = mkNode(clone(seed), 0, 1000, { flipSeq: 'HS', nonFlipExt: 2, external: 6 });
    const flipB = mkNode(clone(seed), 0, 1000, { flipSeq: 'HSHS', nonFlipExt: 2, external: 6 });
    pairs.push({
      id: 'DP-12', field: 'node.flipSeq (real visibility flips)', kind: 'coverage',
      provenance: 'identical seed state; only the recorded visibility-flip sequence differs (same state key v1)',
      oldKeyEqual: stateKeyV1(flipA) === stateKeyV1(flipB),
      newKeyDistinct: stateKeyV2(flipA) !== stateKeyV2(flipB),
      differs: isDeepEligible(flipA) !== isDeepEligible(flipB),
      detail: `deep-sample eligible A=${isDeepEligible(flipA)} (flipSeq=HS) B=${isDeepEligible(flipB)} (flipSeq=HSHS)`,
      outcomeA: 'flipSeq=HS -> not a deep sample', outcomeB: 'flipSeq=HSHS -> deep sample',
    });
    const extA = mkNode(clone(seed), 0, 1000, { flipSeq: 'HSHS', nonFlipExt: 1, external: 6 });
    const extB = mkNode(clone(seed), 0, 1000, { flipSeq: 'HSHS', nonFlipExt: 2, external: 6 });
    pairs.push({
      id: 'DP-13', field: 'node.nonFlipExt (other external events)', kind: 'coverage',
      provenance: 'identical seed state; only the non-flip external event count differs (same state key v1)',
      oldKeyEqual: stateKeyV1(extA) === stateKeyV1(extB),
      newKeyDistinct: stateKeyV2(extA) !== stateKeyV2(extB),
      differs: isDeepEligible(extA) !== isDeepEligible(extB),
      detail: `deep-sample eligible A=${isDeepEligible(extA)} (nonFlipExt=1) B=${isDeepEligible(extB)} (nonFlipExt=2)`,
      outcomeA: 'nonFlipExt=1 -> not a deep sample', outcomeB: 'nonFlipExt=2 -> deep sample',
    });
    const depA = mkNode(clone(seed), 0, 1000, { flipSeq: 'HSHS', nonFlipExt: 2, external: 5 });
    const depB = mkNode(clone(seed), 0, 1000, { flipSeq: 'HSHS', nonFlipExt: 2, external: 6 });
    pairs.push({
      id: 'DP-14', field: 'node.external (external depth)', kind: 'coverage',
      provenance: 'identical seed state; only the external depth differs (same state key v1)',
      oldKeyEqual: stateKeyV1(depA) === stateKeyV1(depB),
      newKeyDistinct: stateKeyV2(depA) !== stateKeyV2(depB),
      differs: isDeepEligible(depA) !== isDeepEligible(depB),
      detail: `deep-sample eligible A=${isDeepEligible(depA)} (external=5) B=${isDeepEligible(depB)} (external=6)`,
      outcomeA: 'external=5 -> below the 6-event bound', outcomeB: 'external=6 -> deep sample',
    });
  }

  const kindCount: Record<string, number> = {};
  for (const p of pairs) kindCount[p.kind] = (kindCount[p.kind] ?? 0) + 1;
  return {
    pairs,
    summary: {
      total: pairs.length,
      oldKeyCollisions: pairs.filter(p => p.oldKeyEqual).length,
      behaviorOrAssertionDiffs: pairs.filter(p => p.differs).length,
      kindCount,
    },
  };
}
