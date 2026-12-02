// B-D01: counterexamples first, then the 4602-point comparison against the existing oracle (read-only).
// Usage (single line): node reports/design/BE-002-B/company/B-D01/evidence/run-4602.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { certifyN, certifySpan, decodeBinary64 } from './proto-span.ts';

const ROOT = new URL('../../../../../../', import.meta.url);
const OUT = new URL('./', import.meta.url);
const EPS = 2 ** -53;

// Verbatim copy of production packages/game-config/src/semantics.ts:985-995 (baseline only; not imported, not modified).
function inverseCdfMinMass(minG: number, maxG: number, alpha: number): number {
  const n = maxG - minG + 1;
  if (n <= 1) return 1;
  if (!(alpha > 0) || !Number.isFinite(alpha)) return 0;
  const first = Math.exp(-Math.log(n) / alpha);
  const last = -Math.expm1(Math.log1p(-1 / n) / alpha);
  return Math.min(first, last);
}
const currentAccept = (n: number, a: number) => inverseCdfMinMass(1, n, a) >= EPS;

// binary64 -> Python float.hex() style, to prove Number(repr) == oracle's binary64
function toPyHex(x: number): string {
  const { m, e } = decodeBinary64(x);
  // normalise to 1.xxxx * 2^E with 52-bit fraction
  const bl = m.toString(2).length;
  const E = e + bl - 1;
  // Python float.hex always prints 13 fraction hex digits
  if (E < -1022) {
    const frac = (m << BigInt(e + 1074)).toString(16).padStart(13, '0');
    return `0x0.${frac}p-1022`;
  }
  const mant = m << BigInt(53 - bl); // 53-bit
  const frac = (mant - (1n << 52n)).toString(16).padStart(13, '0');
  return `0x1.${frac}p${E >= 0 ? '+' : ''}${E}`;
}

const log: string[] = [];
const say = (s: string) => {
  log.push(s);
  console.log(s);
};

// ---------- 1. required counterexamples ----------
const required: Array<{ id: string; n: number; alpha: number; expect: 'ACCEPT' | 'REJECT' }> = [
  { id: 'ISS007-a', n: 2, alpha: 6243314768165358, expect: 'ACCEPT' },
  { id: 'ISS007-b', n: 2, alpha: 6243314768165359, expect: 'REJECT' },
  { id: 'ISS007-c', n: 2, alpha: 6243314768165360, expect: 'REJECT' },
  { id: 'ISS008-a', n: 11, alpha: 858477780502744, expect: 'ACCEPT' },
  { id: 'ISS008-b', n: 11, alpha: 858477780502745, expect: 'REJECT' },
  { id: 'ISS008-c', n: 11, alpha: 1073097225628430, expect: 'REJECT' },
  // the 13 probe mismatches (P019/P020), as distinct (n, alpha)
  { id: 'P019-n2-A', n: 2, alpha: 6243314768165359.0, expect: 'REJECT' },
  { id: 'P019-n2-B', n: 2, alpha: 0.018867924528301886, expect: 'REJECT' },
  { id: 'P019-n11-A', n: 11, alpha: 858477780502744.9, expect: 'REJECT' },
  { id: 'P019-n11-B', n: 11, alpha: 0.06527229469126976, expect: 'REJECT' },
  { id: 'P019-n100-A', n: 100, alpha: 90525377609554.86, expect: 'REJECT' },
  { id: 'P020-n100-B', n: 100, alpha: 0.12535577716556084, expect: 'ACCEPT' },
  { id: 'P019-n1000-A', n: 1000, alpha: 9011705859021.717, expect: 'REJECT' },
];
say('# required counterexamples');
let reqFail = 0;
const reqRows: unknown[] = [];
for (const r of required) {
  const c = certifySpan(1, r.n, r.alpha);
  const ok = c.verdict === r.expect;
  if (!ok) reqFail++;
  reqRows.push({ ...r, alphaHex: toPyHex(r.alpha), current: currentAccept(r.n, r.alpha) ? 'ACCEPT' : 'REJECT', cert: c });
  say(`${ok ? 'PASS' : 'FAIL'} ${r.id} n=${r.n} alpha=${r.alpha} expect=${r.expect} got=${c.verdict}/${c.reason} current=${currentAccept(r.n, r.alpha) ? 'ACCEPT' : 'REJECT'} first=${c.first?.method}@${c.first?.bits} last=${c.last?.method}@${c.last?.bits}`);
}
say(`required: ${required.length - reqFail}/${required.length} pass`);
writeFileSync(new URL('required-vectors-out.json', OUT), JSON.stringify(reqRows, null, 1));

// ---------- 2. 4602-point comparison ----------
const oracle = JSON.parse(readFileSync(new URL('reports/design/BE-002-B/EVIDENCE/03-oracle/oracle-points.json', ROOT), 'utf8'));
const pts: any[] = oracle.points;
let agree = 0, fa = 0, fr = 0, unres = 0, hexMismatch = 0, sideMismatch = 0;
let curAgree = 0, curFa = 0, curFr = 0;
const methods: Record<string, number> = {};
let maxBits = 0, maxEsc = 0;
const rows: string[] = ['idx,n,alpha,kind,exactAccept,certVerdict,certReason,firstMethod,firstBits,lastMethod,lastBits,currentAccept,match'];
for (let i = 0; i < pts.length; i++) {
  const p = pts[i];
  const a = Number(p.alpha);
  if (toPyHex(a) !== p.alphaHex) hexMismatch++;
  const c = certifyN(BigInt(p.n), a);
  for (const s of [c.first!, c.last!]) {
    methods[s.method] = (methods[s.method] ?? 0) + 1;
    if (s.bits > maxBits) maxBits = s.bits;
    if (s.escalations > maxEsc) maxEsc = s.escalations;
  }
  if (c.first!.ok !== p.exactFirstOk || c.last!.ok !== p.exactLastOk) sideMismatch++;
  let match: string;
  if (c.verdict === 'UNRESOLVED') { unres++; match = 'UNRESOLVED'; }
  else if ((c.verdict === 'ACCEPT') === p.exactAccept) { agree++; match = 'AGREE'; }
  else if (c.verdict === 'ACCEPT') { fa++; match = 'FALSE_ACCEPT'; }
  else { fr++; match = 'FALSE_REJECT'; }
  const cur = currentAccept(p.n, a);
  if (cur === p.exactAccept) curAgree++; else if (cur) curFa++; else curFr++;
  rows.push([i, p.n, p.alpha, p.kind, p.exactAccept, c.verdict, c.reason, c.first!.method, c.first!.bits, c.last!.method, c.last!.bits, cur, match].join(','));
}
writeFileSync(new URL('compare-4602.csv', OUT), rows.join('\n') + '\n');
say('# 4602 comparison');
say(`points=${pts.length} hexMismatch=${hexMismatch}`);
say(`prototype: agree=${agree} falseAccept=${fa} falseReject=${fr} unresolved=${unres} perSideMismatch=${sideMismatch}`);
say(`current-production(baseline copy): agree=${curAgree} falseAccept=${curFa} falseReject=${curFr}`);
say(`methods(per side)=${JSON.stringify(methods)} maxBitsUsed=${maxBits} maxEscalations=${maxEsc}`);
const pass = reqFail === 0 && agree === pts.length && fa === 0 && fr === 0 && unres === 0 && hexMismatch === 0 && sideMismatch === 0;
say(`RESULT ${pass ? 'PASS' : 'FAIL'}`);
writeFileSync(new URL('run-4602-out.txt', OUT), log.join('\n') + '\n');
process.exitCode = pass ? 0 : 1;
