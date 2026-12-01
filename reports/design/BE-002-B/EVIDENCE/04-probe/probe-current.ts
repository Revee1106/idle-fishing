// BE-002-B-DESIGN probe: runs CURRENT production code (read-only imports) and the
// temp shadow copy of semantics.ts (verbatim + export line). No production edits.
import { readFileSync } from 'node:fs';
import { ratio, lerpCurve, roundMicro, clamp } from 'file:///E:/idle-fishing-backend/packages/game-core/src/math/index.ts';
import { workFromMs, actionRateMicro, integrateWork, completionTimeMs } from 'file:///E:/idle-fishing-backend/packages/game-core/src/time/work.ts';
import { u53FromTwoNext32, nextU53, deriveStreamWords } from 'file:///E:/idle-fishing-backend/packages/game-core/src/random/xoshiro.ts';
import {
  inverseCdfMinMass, requiredWorkMicro, checkStageWork, piecewiseYAt, maxPiecewiseYInRange, maxFightBaseMs, physicsOk, EPS_2_53,
} from './shadow/semantics.ts';
import { mutatePack, rawParsed, cloneJson } from 'file:///E:/idle-fishing-backend/tests/backend/be-001/config-fixtures.ts';
import { validateConfig } from 'file:///E:/idle-fishing-backend/packages/game-config/src/index.ts';

let id = 0;
const results: Array<Record<string, unknown>> = [];
function rec(group: string, name: string, observed: unknown, expectedPrediction: unknown) {
  id += 1;
  const fix = (v: unknown): unknown => typeof v === 'bigint' ? v.toString() + 'n' : (typeof v === 'number' && !Number.isFinite(v)) ? 'NUM:' + String(v) : v;
  const obs = fix(observed);
  const exp = fix(expectedPrediction);
  const match = JSON.stringify(obs) === JSON.stringify(exp);
  results.push({ id: `P${String(id).padStart(3, '0')}`, group, name, observed: obs, prediction: exp, predictionConfirmed: match });
}
function tryCall<T>(f: () => T): T | string {
  try { return f(); } catch (e: any) { return `THROW ${e?.code ?? e?.name}: ${e?.detail ?? e?.message}`; }
}

// ---------------- B0-01 ratio ----------------
rec('B0-01', "ratio('1',1e-100,1e308) (exact ~1e-208)", ratio('1', 1e-100, 1e308), 1);
rec('B0-01', "ratio('1',1e-308,1e308) (exact ~1)", ratio('1', 1e-308, 1e308), 1);
rec('B0-01', "ratio('1',1e-300,1e300) exact=1/(1+1)=0.5", ratio('1', 1e-300, 1e300), 1);
rec('B0-01', "ratio('1',1,1) = 0.5", ratio('1', 1, 1), 0.5);
rec('B0-01', "ratio('1',1e308,1e308) exact~1e-616 -> numericLimit?", tryCall(() => ratio('1', 1e308, 1e308)), 'THROW NUMERIC_LIMIT: ratio underflows to zero');
rec('B0-01', "ratio(10^309 digits) A not finite", tryCall(() => ratio('1' + '0'.repeat(309), 1, 1)), 'see observed');
rec('B0-01', "ratio('5e-324 path') a=1,k=5e-324,d=1", ratio('1', 5e-324, 1), 1);

// ---------------- B0-02 lerp ----------------
const c1 = { points: [{ x: 0, y: 1e308 }, { x: 1, y: 1 }] };
rec('B0-02', 'lerpCurve([0,1e308]->[1,1]) at x=1 (exact 1)', lerpCurve(c1, 1), 1);
rec('B0-02', 'lerpCurve 3pts [0,1e308],[1,1],[2,5] at x=1', lerpCurve({ points: [{ x: 0, y: 1e308 }, { x: 1, y: 1 }, { x: 2, y: 5 }] }, 1), 1);
rec('B0-02', 'lerpCurve([0,1.7e308]->[1,-1.7e308]) at x=1 (dy overflow branch)', tryCall(() => lerpCurve({ points: [{ x: 0, y: 1.7e308 }, { x: 1, y: -1.7e308 }] }, 1)), -1.7e308);
rec('B0-02', 'lerpCurve([0,0.1]->[3,0.7]) at x=3', lerpCurve({ points: [{ x: 0, y: 0.1 }, { x: 3, y: 0.7 }] }, 3), 0.7);
rec('B0-02', 'piecewiseYAt([0,1e308]->[1,1],[2,5]) at x=1', piecewiseYAt([{ x: 0, y: 1e308 }, { x: 1, y: 1 }, { x: 2, y: 5 }], 1), 1);
rec('B0-02', 'piecewiseYAt([0,1.7e308]->[1,0],[2,0]) x=0.5 (dy*dx fine)', piecewiseYAt([{ x: 0, y: 1.7e308 }, { x: 1, y: 0 }, { x: 2, y: 0 }], 0.5), 8.5e307);
rec('B0-02', 'maxPiecewiseYInRange y=[1.7e308,1.7e308] range [0,1] -> Infinity hidden?', maxPiecewiseYInRange([{ x: 0, y: 1.7e308 }, { x: 10, y: 1.7e308 }], 0, 10), 1.7e308);
rec('B0-02', 'maxPiecewiseYInRange midpoint overflow ([0,1.7e308],[2,1.7e308]) at x=1', maxPiecewiseYInRange([{ x: 0, y: -1.7e308 }, { x: 2, y: 1.7e308 }], 1, 2), 1.7e308);
rec('B0-02', 'piecewiseYAt([0,-1.7e308],[2,1.7e308]) x=1 (dy overflow -> NaN?)', piecewiseYAt([{ x: 0, y: -1.7e308 }, { x: 2, y: 1.7e308 }], 1), 0);
rec('B0-02', 'maxPiecewiseYInRange with y=Infinity is not schema-legal; y=1e308 range sum', maxPiecewiseYInRange([{ x: 0, y: 1e308 }, { x: 1, y: 1 }], 0, 1), 1e308);

// ---------------- B1/B2 span ----------------
const oracle = JSON.parse(readFileSync('./oracle-points.json', 'utf8'));
const pts: any[] = oracle.points;
let agree = 0, falseAccept = 0, falseReject = 0;
const disagreements: any[] = [];
for (const p of pts) {
  const alpha = Number(p.alpha);
  const mass = inverseCdfMinMass(1, p.n, alpha); // n=maxG-minG+1
  const cur = mass >= EPS_2_53;
  if (cur === p.exactAccept) agree += 1;
  else {
    if (cur) falseAccept += 1; else falseReject += 1;
    if (disagreements.length < 40) disagreements.push({ n: p.n, alpha: p.alpha, kind: p.kind, currentAccept: cur, exactAccept: p.exactAccept, massHex: mass.toString(), massMinus2_53: mass - EPS_2_53 });
  }
}
rec('B1', `inverseCdfMinMass vs exact over ${pts.length} oracle points: agree`, agree, pts.length);
rec('B1', 'false accepts (current accepts, exact rejects)', falseAccept, 0);
rec('B1', 'false rejects (current rejects, exact accepts)', falseReject, 0);
const named = [
  [2, 6243314768165358], [2, 6243314768165359], [2, 6243314768165360],
  [11, 858477780502743], [11, 858477780502744], [11, 858477780502745], [11, 9e15], [11, 0.06527229469126977], [11, 0.06527229469126976],
];
const uMax = 1 - 2 ** -53;
const sampleIndex = (n: number, a: number, u: number) => Math.min(n - 1, Math.floor(n * Math.pow(u, a)));
for (const [n, a] of named) {
  const m = inverseCdfMinMass(1, n, a);
  rec('B1/B2', `n=${n} alpha=${a}: currentAccept / V8 top idx at uMax / V8 idx at U=0 / V8 idx at 2^-53`, {
    currentAccept: m >= EPS_2_53, topAtUmax: sampleIndex(n, a, uMax), atZero: sampleIndex(n, a, 0), atMinU: sampleIndex(n, a, 2 ** -53),
  }, 'see observed');
}
// V8 bisection: largest alpha (binary64) where sampleIndex(n,alpha,uMax)===n-1
function nextUp(x: number): number { const b = new Float64Array([x]); const u = new BigUint64Array(b.buffer); u[0] += 1n; return b[0]!; }
function nextDown(x: number): number { const b = new Float64Array([x]); const u = new BigUint64Array(b.buffer); u[0] -= 1n; return b[0]!; }
function bitsOf(x: number): bigint { return new BigUint64Array(new Float64Array([x]).buffer)[0]!; }
function fromBits(b: bigint): number { const u = new BigUint64Array([b]); return new Float64Array(u.buffer)[0]!; }
const v8Last: Record<string, unknown> = {};
for (const n of [2, 11, 100, 1000]) {
  let lo = bitsOf(1), hi = bitsOf(1e17);
  while (hi - lo > 1n) { const mid = (lo + hi) / 2n; if (sampleIndex(n, fromBits(mid), uMax) === n - 1) lo = mid; else hi = mid; }
  // verify monotone neighbourhood
  const a = fromBits(lo);
  const nb = [-3, -2, -1, 0, 1, 2, 3].map((k) => { let v = a; for (let i = 0; i < Math.abs(k); i++) v = k < 0 ? nextDown(v) : nextUp(v); return [v, sampleIndex(n, v, uMax)]; });
  v8Last[n] = { lastAlphaReachingTop: a, neighbours: nb };
}
rec('B2', 'V8 Math.pow: last alpha reaching top index at uMax (bisection)', v8Last, 'compare libm: 2->6243314768165359, 11->858477780502745.6, 100->90525377609555.44, 1000->9011705859022.223');
// first bucket: smallest alpha such that U=2^-53 maps to index>=1, i.e. index 0 only at U<some lattice point; reachability of index 0 always (U=0). reachability of index 1 for alpha<1:
const v8First: Record<string, unknown> = {};
for (const n of [2, 11, 100, 1000]) {
  // index 0 is reached by U=0 always. Spec requires span>=2^-53; check V8: is index 0 reached by U=2^-53 ?
  let lo = bitsOf(1e-6), hi = bitsOf(1);
  // predicate: sampleIndex(n,a,2^-53)===0 is monotone increasing in a (pow decreasing as a grows for u<1)
  while (hi - lo > 1n) { const mid = (lo + hi) / 2n; if (sampleIndex(n, fromBits(mid), 2 ** -53) === 0) hi = mid; else lo = mid; }
  v8First[n] = { smallestAlphaWhereU2m53GivesIdx0: fromBits(hi), exactB: n === 11 ? '0.0652722946912697595509313782401' : 'see oracle' };
}
rec('B2', 'V8: smallest alpha with floor(n*pow(2^-53,alpha))==0 (first bucket has >=2 lattice pts)', v8First, 'equals B*(n) up to rounding');

// U53 lattice
rec('B2', 'u53FromTwoNext32(0xffffffff,0xffffffff) === 1-2^-53', u53FromTwoNext32(0xffffffff, 0xffffffff) === uMax, true);
rec('B2', 'u53FromTwoNext32(0xffffffe0,0xffffffc0) === 1-2^-53', u53FromTwoNext32(0xffffffe0, 0xffffffc0) === uMax, true);
rec('B2', 'u53FromTwoNext32(0xffffffdf,0xffffffff) < 1-2^-53', u53FromTwoNext32(0xffffffdf, 0xffffffff) < uMax, true);
rec('B2', 'u53FromTwoNext32(0,0) === 0', u53FromTwoNext32(0, 0), 0);
rec('B2', 'u53FromTwoNext32(0,64) === 2^-53', u53FromTwoNext32(0, 64) === 2 ** -53, true);
{
  let words = deriveStreamWords(12345, 'capture');
  let maxU = 0, minU = 1; const N = 2_000_000;
  for (let i = 0; i < N; i++) { const r = nextU53(words); words = r.state; if (r.u > maxU) maxU = r.u; if (r.u < minU) minU = r.u; }
  rec('B2', `empirical ${N} draws seed 12345 'capture': max u, min u (not a proof)`, { maxU, minU, gapToUmax: uMax - maxU }, 'see observed');
}

// ---------------- A/B group 1 ----------------
rec('AB1', 'roundMicro(0.0000004) -> 1 (min-1 rule)', roundMicro(0.0000004), '1');
rec('AB1', 'roundMicro(0) -> 0', roundMicro(0), '0');
rec('AB1', 'roundMicro(9007199254.740991) (x*1e6 rounding)', tryCall(() => roundMicro(9007199254.740991)), 'see observed');
rec('AB1', 'roundMicro(9007199254.740993) -> NUMERIC_LIMIT', tryCall(() => roundMicro(9007199254.740993)), 'THROW NUMERIC_LIMIT: roundMicro exceeds safe integer range');
rec('AB1', 'roundMicro(0.0000005) Math.round half-up', roundMicro(0.0000005), '1');
rec('AB1', 'roundMicro(2.5e-6) -> 3 (Math.round(2.5)=3; float 2.5e-6*1e6=?)', roundMicro(2.5e-6), 'see observed');
rec('AB1', 'workFromMs(x) === roundMicro(x) on samples (wrapper)', [0, 4e-7, 1, 2.5e-6, 123.4567895].every((x) => workFromMs(x) === roundMicro(x)), true);
rec('AB1', 'actionRateMicro(1e-7) -> 1n', actionRateMicro(1e-7), 1n);
rec('AB1', "actionRateMicro(2,'2000000')", actionRateMicro(2, '2000000'), 2000000n);
rec('AB1', "actionRateMicro(3,'2000000') capped", actionRateMicro(3, '2000000'), 2000000n);
rec('AB1', 'actionRateMicro(1e10) -> NUMERIC_LIMIT', tryCall(() => actionRateMicro(1e10)), 'THROW NUMERIC_LIMIT: see observed');
rec('AB1', "actionRateMicro(1,'0') -> INVALID_ARGUMENT", tryCall(() => actionRateMicro(1, '0')), 'see observed');
rec('AB1', "integrateWork('0','1000000',0,1,1000000n)", integrateWork('0', '1000000', 0, 1, 1000000n), { done: '1000000', completedAtMs: 1, reachedRequired: true });
rec('AB1', "integrateWork('0','1000001',0,1,1000000n)", integrateWork('0', '1000001', 0, 1, 1000000n), { done: '1000000', completedAtMs: null, reachedRequired: false });
rec('AB1', "integrateWork('0','1000001',0,2,1000000n) ceil -> 2", integrateWork('0', '1000001', 0, 2, 1000000n), { done: '1000001', completedAtMs: 2, reachedRequired: true });
rec('AB1', "integrateWork at MAX_SAFE dt with rate 1n required 2^63 (not reached)", tryCall(() => integrateWork('0', '9223372036854775808', 0, Number.MAX_SAFE_INTEGER, 1n)), 'see observed');
rec('AB1', "integrateWork elapsed>dt branch: can it trigger? done+dt*rate>=req implies ceil<=dt", 'proof: needed<=dt*rate => ceil(needed/rate)<=dt', 'proof: needed<=dt*rate => ceil(needed/rate)<=dt');

// ---------------- A/B group 2 ----------------
rec('AB2', "completionTimeMs('0','9223372036854775808',0,1n) -> null", completionTimeMs('0', '9223372036854775808', 0, 1n), null);
rec('AB2', "integrateWork same inputs over [0,MAX_SAFE] -> not reached (no throw)", tryCall(() => integrateWork('0', '9223372036854775808', 0, Number.MAX_SAFE_INTEGER, 1n).reachedRequired), false);
rec('AB2', "completionTimeMs('0','9007199254740991',1,1n) -> null (start+ms unsafe)", completionTimeMs('0', '9007199254740991', 1, 1n), null);
rec('AB2', "integrateWork('0','9007199254740991',0,MAX,1n) -> completes at MAX", integrateWork('0', '9007199254740991', 0, Number.MAX_SAFE_INTEGER, 1n).completedAtMs, 9007199254740991);
rec('AB2', 'requiredWorkMicro(9007199254.740993ms) returns BigInt > 2^53 (no safe check)', String(requiredWorkMicro(9007199254.740993, { minWorkMs: 0, maxWorkMs: 1e12 })), 'see observed');
rec('AB2', 'requiredWorkMicro(1e12,..) vs roundMicro(1e12)', { semantics: String(requiredWorkMicro(1e12, { minWorkMs: 0, maxWorkMs: 1e12 })), core: tryCall(() => roundMicro(1e12)) }, 'see observed');
rec('AB2', 'requiredWorkMicro(4e-7) -> 0n while roundMicro -> 1', { semantics: String(requiredWorkMicro(4e-7, { minWorkMs: 0, maxWorkMs: 10 })), core: roundMicro(4e-7) }, { semantics: '0', core: '1' });
rec('AB2', 'requiredWorkMicro(Infinity) -> null; clamped by maxWorkMs finite?', String(requiredWorkMicro(Infinity, { minWorkMs: 0, maxWorkMs: 10 })), 'see observed');

// ---------------- A/B group 3: checkStageWork ----------------
{
  const issues: any[] = [];
  checkStageWork(100, { minRealMs: 5000, maxActiveMs: 1000, minWorkMs: 0, maxWorkMs: 1000 }, 'x', '/p', issues);
  rec('AB3', 'checkStageWork ignores minRealMs>maxActiveMs (100ms work, minReal 5000, maxActive 1000)', issues.length, 0);
  const i2: any[] = [];
  checkStageWork(1000, { minRealMs: 0, maxActiveMs: 1000, minWorkMs: 0, maxWorkMs: 2000 }, 'x', '/p', i2);
  rec('AB3', 'checkStageWork boundary required==limit (1000ms in 1000ms) legal', i2.length, 0);
  const i3: any[] = [];
  checkStageWork(1000.0000005, { minRealMs: 0, maxActiveMs: 1000, minWorkMs: 0, maxWorkMs: 2000 }, 'x', '/p', i3);
  rec('AB3', 'checkStageWork required=limit+1 micro rejected', i3.length, 1);
  const i4: any[] = [];
  checkStageWork(Infinity, { minRealMs: 0, maxActiveMs: 1000, minWorkMs: 0, maxWorkMs: 2000 }, 'x', '/p', i4);
  rec('AB3', 'checkStageWork Infinity base clamps to maxWorkMs=2000 -> rejected by size not by Infinity', i4.length, 1);
}

// ---------------- B3 fight bound ----------------
const FORMAL = { experiment: false };
const all = () => ({ type: 'ALL' as const, children: [] as any[] });
const codes = (v: any) => (v.ok ? v.data.issues : v.error.issues).filter((i: any) => i.severity === 'ERROR').map((i: any) => `${i.code}@${i.path}`);
function run(m: (c: any) => void) { return validateConfig(rawParsed(mutatePack(m, FORMAL)) as any, 'RELEASE') as any; }
function addHeavy(config: any, eligibility: any) {
  const species = cloneJson(config.species['species.carp']);
  config.timing.fight.maxWorkMs = 200_000;
  config.species['species.heavy'] = { ...species, id: 'species.heavy', nameKey: 'name.species.heavy', combat: { ...species.combat, fightBaseMs: { points: [{ x: 50, y: 500_000 }, { x: 199, y: 500_000 }] } } };
  config.populations['population.pond.heavy'] = { ...cloneJson(config.populations['population.pond.carp']), id: 'population.pond.heavy', speciesId: 'species.heavy', eligibility };
}
{
  // check how the test builds all(): read from test source to be faithful
  const src = readFileSync('E:/idle-fishing-backend/tests/backend/be-001/rework02-invariants.test.ts', 'utf8');
  const m = src.match(/const all = [^\n]*\n?[^\n]*/);
  rec('B3', 'all() definition in R2 test (source excerpt)', m ? m[0] : 'not found', 'see observed');
}
let capturedConfig: any = null;
const overloaded = run((c) => { addHeavy(c, all()); const h = c.species['species.heavy']; c.species['species.heavy'] = { ...h, combat: { ...h.combat, sustainN: 10_000 } }; capturedConfig = cloneJson(c); });
rec('B3', 'R2-N07 overloaded (sustainN 10000) current validateConfig ok', { ok: overloaded.ok, codes: codes(overloaded) }, { ok: true, codes: [] });
const live = run((c) => addHeavy(c, all()));
rec('B3', 'R2-N07 live heavy current', { ok: live.ok, codes: codes(live) }, { ok: false, codes: ['CFG04_STAGE_WORK@/config/timing/fight'] });
const dead = run((c) => addHeavy(c, { type: 'NOT', child: all() }));
rec('B3', 'R2-N07 dead heavy current', { ok: dead.ok, codes: codes(dead) }, { ok: true, codes: [] });
if (capturedConfig) {
  rec('B3', 'maxFightBaseMs(overloaded) current shadow (heavy skipped by physicsOk)', maxFightBaseMs(capturedConfig), 'see observed');
  const h = capturedConfig.species['species.heavy'];
  rec('B3', 'physicsOk(heavy, 50g, rod.basic, line.basic)', physicsOk(h, 50, capturedConfig.rods['rod.basic'], capturedConfig.lines['line.basic']), false);
}

// ---------------- summary ----------------
const confirmed = results.filter((r) => r.predictionConfirmed).length;
console.log(JSON.stringify({ total: results.length, predictionsConfirmed: confirmed, results, spanDisagreementsSample: disagreements }, null, 1));
