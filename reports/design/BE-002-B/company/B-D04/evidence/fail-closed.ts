/**
 * B-D04-R1 evidence -- fail-closed propagation of an uncertifiable work bound.
 *
 * PROTOTYPE ONLY, not production code.
 *
 * Problem: `requiredWorkMicro` clamps first and checks finiteness afterwards:
 *   const clamped = Math.min(maxWorkMs, Math.max(minWorkMs, baseMs));
 *   if (!Number.isFinite(clamped) ...) return null;
 * so Infinity becomes maxWorkMs and can pass `required <= maxActiveMs*1e6`
 * whenever maxWorkMs == maxActiveMs.  Turning "uncertifiable" into Infinity
 * therefore does NOT fail closed.
 *
 * Recommended design: keep the numeric clamp semantics untouched, and carry an
 * explicit certification state from maxFightBaseMs to checkStageWork:
 *   type WorkBound =
 *     | { certified: true; baseMs: number }
 *     | { certified: false; reason: string };
 * checkStageWork rejects `certified:false` before any clamping.  A finite but
 * huge baseMs stays certified and is clamped exactly as today; only genuinely
 * uncertifiable inputs (null curve maximum, non-finite arithmetic, NaN) fail.
 *
 * The runner reproduces the current behaviour for both the old "silent 0" wiring
 * and the naive "null -> Infinity" wiring, then compares them with the design.
 *
 * Usage:  node fail-closed.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const semanticsPath = join(here, '../../../../../../packages/game-config/src/semantics.ts');
const MICRO_PER_MS = 1_000_000n;

type Bounds = { minWorkMs: number; maxWorkMs: number; minRealMs: number; maxActiveMs: number };
type Issue = { code: string; detail: string };

/** Verbatim source of semantics.ts:1169-1175 and 1181-1194 at the fixed HEAD. */
export const CURRENT_SOURCE_TEXT = `function requiredWorkMicro(baseMs: number, bounds: { minWorkMs: number; maxWorkMs: number }): bigint | null {
  const clamped = Math.min(bounds.maxWorkMs, Math.max(bounds.minWorkMs, baseMs));
  if (!Number.isFinite(clamped) || clamped < 0) return null;
  const rounded = Math.round(clamped * 1_000_000);
  if (!Number.isFinite(rounded)) return null;
  return BigInt(rounded);
}

/**
 * Normal speed is 1e6 micro-work per real ms. ceilDiv(required,1e6) <= maxActive
 * is equivalent to required <= maxActive*1e6 for positive integers.
 */
function checkStageWork(
  baseMs: number,
  bounds: { minRealMs: number; maxActiveMs: number; minWorkMs: number; maxWorkMs: number },
  label: string,
  path: string,
  issues: ConfigIssue[]
): void {
  if (!(bounds.minWorkMs <= bounds.maxWorkMs)) return;
  const required = requiredWorkMicro(baseMs, bounds);
  const limit = BigInt(bounds.maxActiveMs) * MICRO_PER_MS;
  if (required === null || required > limit) {
    issues.push(makeIssue(path, 'CFG04_STAGE_WORK', \`\${label} work cannot complete within maxActiveMs at normal speed\`));
  }
}`;

export function requiredWorkMicro(baseMs: number, bounds: { minWorkMs: number; maxWorkMs: number }): bigint | null {
  const clamped = Math.min(bounds.maxWorkMs, Math.max(bounds.minWorkMs, baseMs));
  if (!Number.isFinite(clamped) || clamped < 0) return null;
  const rounded = Math.round(clamped * 1_000_000);
  if (!Number.isFinite(rounded)) return null;
  return BigInt(rounded);
}

export function checkStageWorkCurrent(baseMs: number, bounds: Bounds, label: string): Issue[] {
  const issues: Issue[] = [];
  if (!(bounds.minWorkMs <= bounds.maxWorkMs)) return issues;
  const required = requiredWorkMicro(baseMs, bounds);
  const limit = BigInt(bounds.maxActiveMs) * MICRO_PER_MS;
  if (required === null || required > limit) {
    issues.push({ code: 'CFG04_STAGE_WORK', detail: `${label} work cannot complete within maxActiveMs at normal speed` });
  }
  return issues;
}

export type WorkBound = { certified: true; baseMs: number } | { certified: false; reason: string };

/** Recommended replacement for the numeric return of maxFightBaseMs. */
export function maxFightBaseBound(curveMaxMs: number | null, basicMs: number): WorkBound {
  if (curveMaxMs === null) return { certified: false, reason: 'curve maximum cannot be certified' };
  if (!Number.isFinite(curveMaxMs) || !Number.isFinite(basicMs)) {
    return { certified: false, reason: 'fight work input is not finite' };
  }
  const total = basicMs + curveMaxMs;
  if (!Number.isFinite(total)) return { certified: false, reason: 'fight work upper bound is not finite' };
  return { certified: true, baseMs: total };
}

/** Same for maxCastBaseMs: a non-finite total is uncertifiable, not clamped. */
export function maxCastBaseBound(baseMs: number): WorkBound {
  if (!Number.isFinite(baseMs)) return { certified: false, reason: 'cast work upper bound is not finite' };
  return { certified: true, baseMs };
}

/** Recommended checkStageWork: reject uncertifiable before any clamping. */
export function checkStageWorkFixed(bound: WorkBound, bounds: Bounds, label: string): Issue[] {
  const issues: Issue[] = [];
  if (!(bounds.minWorkMs <= bounds.maxWorkMs)) return issues;
  if (!bound.certified) {
    issues.push({ code: 'CFG04_STAGE_WORK', detail: `${label} work upper bound cannot be certified (${bound.reason})` });
    return issues;
  }
  const required = requiredWorkMicro(bound.baseMs, bounds);
  const limit = BigInt(bounds.maxActiveMs) * MICRO_PER_MS;
  if (required === null || required > limit) {
    issues.push({ code: 'CFG04_STAGE_WORK', detail: `${label} work cannot complete within maxActiveMs at normal speed` });
  }
  return issues;
}

// ---- verbatim source check ------------------------------------------------
const source = readFileSync(semanticsPath, 'utf8');
const normalize = (text: string): string =>
  text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/, ''))
    .join('\n')
    .trim();
const requiredStart = source.indexOf('function requiredWorkMicro(');
const checkStart = source.indexOf('/**\n * Normal speed is 1e6 micro-work');
const checkEnd = source.indexOf('function piecewiseYAt(');
const liveSlice = source.slice(requiredStart, checkStart) + source.slice(checkStart, checkEnd).trimEnd();
const baselineVerbatim =
  requiredStart >= 0 && checkStart > requiredStart && checkEnd > checkStart &&
  normalize(liveSlice) === normalize(CURRENT_SOURCE_TEXT);

// ---- call-chain vectors ---------------------------------------------------
type Case = {
  id: string;
  curveMax: number | null;
  basicMs: number;
  bounds: Bounds;
  expectOld: 'accept' | 'reject';
  expectNaive: 'accept' | 'reject';
  expectFixed: 'accept' | 'reject';
  note: string;
};

const bounds = (maxWorkMs: number, maxActiveMs: number): Bounds => ({ minWorkMs: 1, maxWorkMs, minRealMs: 1, maxActiveMs });

const cases: Case[] = [
  {
    id: 'F01',
    curveMax: null,
    basicMs: 6000,
    bounds: bounds(500000, 500000),
    expectOld: 'accept',
    expectNaive: 'accept',
    expectFixed: 'reject',
    note: 'review example: uncertifiable curve, maxWorkMs == maxActiveMs; Infinity clamps to 500000 and passes',
  },
  {
    id: 'F02',
    curveMax: 1e308,
    basicMs: 1e308,
    bounds: bounds(500000, 500000),
    expectOld: 'accept',
    expectNaive: 'accept',
    expectFixed: 'reject',
    note: 'finite inputs but the sum overflows to Infinity',
  },
  {
    id: 'F03',
    curveMax: null,
    basicMs: 6000,
    bounds: bounds(100000, 500000),
    expectOld: 'accept',
    expectNaive: 'accept',
    expectFixed: 'reject',
    note: 'naive Infinity is clamped to maxWorkMs=100000, still below maxActiveMs=500000',
  },
  {
    id: 'F04',
    curveMax: 1e9,
    basicMs: 6000,
    bounds: bounds(500000, 500000),
    expectOld: 'accept',
    expectNaive: 'accept',
    expectFixed: 'accept',
    note: 'legitimate finite huge bound: normal clamp semantics must be preserved',
  },
  {
    id: 'F05',
    curveMax: 54000,
    basicMs: 6000,
    bounds: bounds(100000, 60000),
    expectOld: 'accept',
    expectNaive: 'accept',
    expectFixed: 'accept',
    note: 'R3-N02 equality boundary',
  },
  {
    id: 'F06',
    curveMax: 54001,
    basicMs: 6000,
    bounds: bounds(100000, 60000),
    expectOld: 'reject',
    expectNaive: 'reject',
    expectFixed: 'reject',
    note: 'R3-N02 one millisecond over',
  },
  {
    id: 'F07',
    curveMax: 500000,
    basicMs: 0,
    bounds: bounds(500000, 500000),
    expectOld: 'accept',
    expectNaive: 'accept',
    expectFixed: 'accept',
    note: 'certified finite bound exactly at the limit',
  },
  {
    id: 'F08',
    curveMax: Number.NaN,
    basicMs: 6000,
    bounds: bounds(500000, 500000),
    expectOld: 'accept',
    expectNaive: 'accept',
    expectFixed: 'reject',
    note: 'NaN bound: current wiring converts it to Infinity and then clamps',
  },
  {
    id: 'F09',
    curveMax: 0,
    basicMs: Number.POSITIVE_INFINITY,
    bounds: bounds(500000, 500000),
    expectOld: 'accept',
    expectNaive: 'accept',
    expectFixed: 'reject',
    note: 'basic work overflow',
  },
  {
    id: 'F10',
    curveMax: 1e100,
    basicMs: 1e100,
    bounds: bounds(500000, 400000),
    expectOld: 'reject',
    expectNaive: 'reject',
    expectFixed: 'reject',
    note: 'certified finite bound above the active limit; normal clamp to maxWorkMs still exceeds maxActiveMs',
  },
  {
    id: 'F11',
    curveMax: null,
    basicMs: 6000,
    bounds: bounds(1000000, 1000000),
    expectOld: 'accept',
    expectNaive: 'accept',
    expectFixed: 'reject',
    note: 'same fail-open with a larger equal pair',
  },
];

/** Old wiring: an uncertifiable curve was silently replaced by 0. */
function oldAccepted(c: Case): boolean {
  const extra = c.curveMax === null ? 0 : c.curveMax;
  const total = c.basicMs + extra;
  const baseMs = Number.isFinite(total) ? total : Number.POSITIVE_INFINITY;
  return checkStageWorkCurrent(baseMs, c.bounds, 'fight').length === 0;
}
/** Naive wiring: an uncertifiable curve becomes Infinity. */
function naiveAccepted(c: Case): boolean {
  const extra = c.curveMax === null ? Number.POSITIVE_INFINITY : c.curveMax;
  const total = c.basicMs + extra;
  const baseMs = Number.isFinite(total) ? total : Number.POSITIVE_INFINITY;
  return checkStageWorkCurrent(baseMs, c.bounds, 'fight').length === 0;
}
function fixedAccepted(c: Case): boolean {
  const bound = maxFightBaseBound(c.curveMax, c.basicMs);
  return checkStageWorkFixed(bound, c.bounds, 'fight').length === 0;
}

const rows = cases.map((c) => {
  const old = oldAccepted(c);
  const naive = naiveAccepted(c);
  const fixed = fixedAccepted(c);
  const oldVerdict = old ? 'accept' : 'reject';
  const naiveVerdict = naive ? 'accept' : 'reject';
  const fixedVerdict = fixed ? 'accept' : 'reject';
  const ok = oldVerdict === c.expectOld && naiveVerdict === c.expectNaive && fixedVerdict === c.expectFixed;
  return { ...c, oldVerdict, naiveVerdict, fixedVerdict, ok };
});
const failures = rows.filter((r) => !r.ok);
const allPass = baselineVerbatim && failures.length === 0;

const summary = {
  environment: { node: process.version, v8: process.versions.v8, platform: `${process.platform} ${process.arch}` },
  baselineVerbatim,
  cases: rows.length,
  oldFailures: rows.filter((r) => r.oldVerdict !== r.expectOld).length,
  naiveFailures: rows.filter((r) => r.naiveVerdict !== r.expectNaive).length,
  fixedFailures: rows.filter((r) => r.fixedVerdict !== r.expectFixed).length,
};
writeFileSync(join(here, 'fail-closed-out.json'), JSON.stringify({ allPass, summary, rows, failures }, null, 1) + '\n', 'utf8');

const lines: string[] = [];
lines.push('B-D04-R1 fail-closed propagation prototype');
lines.push(`node ${process.version} / V8 ${process.versions.v8} / ${process.platform} ${process.arch}`);
lines.push(`verbatim copy vs live semantics.ts: ${baselineVerbatim}`);
lines.push('');
lines.push('case curveMax     basicMs   bounds(maxWork/maxActive)  old    naive  fixed   expected');
for (const r of rows) {
  lines.push(
    `${r.id}  ${String(r.curveMax).padEnd(11)} ${String(r.basicMs).padEnd(9)} ${String(r.bounds.maxWorkMs).padStart(7)}/${String(r.bounds.maxActiveMs).padEnd(8)} ${r.oldVerdict.padEnd(6)} ${r.naiveVerdict.padEnd(6)} ${r.fixedVerdict.padEnd(6)}  ${r.expectOld}/${r.expectNaive}/${r.expectFixed}`
  );
}
lines.push('');
lines.push(`old (silent 0) failures: ${summary.oldFailures}/${summary.cases}`);
lines.push(`naive (null -> Infinity) failures: ${summary.naiveFailures}/${summary.cases}`);
lines.push(`fixed (certified WorkBound) failures: ${summary.fixedFailures}/${summary.cases}`);
lines.push(`ALL PASS: ${allPass}`);
writeFileSync(join(here, 'fail-closed-out.txt'), lines.join('\n') + '\n', 'utf8');
console.log(lines.join('\n'));
if (!allPass) process.exitCode = 1;
