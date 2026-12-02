import { readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';

export const root = new URL('../../../../../../', import.meta.url);
export const save = (name, value) => writeFileSync(new URL(name, import.meta.url),
  JSON.stringify(value, (_, v) => typeof v === 'bigint' ? String(v) : v, 2) + '\n');

// Read only the named, self-contained functions. Do not execute D04's top-level runner.
async function readFunctions(url, start, stop, exports) {
  const source = readFileSync(url, 'utf8');
  const begin = source.indexOf(start);
  const end = source.indexOf(stop, begin + start.length);
  assert.ok(begin >= 0 && end > begin);
  const js = stripTypeScriptTypes(source.slice(begin, end) + '\n' + exports);
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
}
const current = await readFunctions(new URL('packages/game-config/src/semantics.ts', root),
  'const MICRO_PER_MS =', 'function piecewiseYAt(',
  "import { makeIssue } from '" + new URL('packages/game-config/src/util.ts', root).href +
  "'; export { requiredWorkMicro, checkStageWork };");
export const currentStage = current.checkStageWork;
export const currentQuantize = current.requiredWorkMicro;
export const upstream = await readFunctions(new URL('../../B-D04/evidence/fail-closed.ts', import.meta.url),
  'export type WorkBound', '/** Recommended checkStageWork', '');

export function quantizeCertified(baseMs, bounds) {
  const clamped = Math.min(bounds.maxWorkMs, Math.max(bounds.minWorkMs, baseMs));
  if (!Number.isFinite(clamped) || clamped < 0) return null;
  const rounded = Math.round(clamped * 1_000_000);
  if (!Number.isSafeInteger(rounded)) return null;
  return BigInt(rounded === 0 && clamped > 0 ? 1 : rounded);
}

// bounds have already passed schema and duration-order validation.
export function assess(bound, bounds) {
  if (!bound.certified) return { reason: 'uncertified', required: null };
  const required = quantizeCertified(bound.baseMs, bounds);
  if (required === null) return { reason: 'unquantizable', required };
  const limit = BigInt(bounds.maxActiveMs) * 1_000_000n;
  return { reason: required > limit ? 'over-time' : 'ok', required };
}

export function observed(fn) {
  try {
    const value = fn();
    return typeof value === 'bigint' ? value.toString() : value;
  } catch (error) {
    if (error.name !== 'CoreFault') throw error;
    return error.code;
  }
}
