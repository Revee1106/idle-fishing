// B-D01: supplementary vectors (vs independent mpmath reference), equality and budget experiments.
// Usage (single line): node reports/design/BE-002-B/company/B-D01/evidence/run-supp.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { certifyN, certifySpan, type Budget } from './proto-span.ts';

const OUT = new URL('./', import.meta.url);
const lines: string[] = [];
const say = (s: string) => { lines.push(s); console.log(s); };
let failures = 0;

// ---------- 1. supplementary vectors vs reference ----------
const ref = JSON.parse(readFileSync(new URL('ref-supplementary.json', OUT), 'utf8'));
say(`# supplementary vectors vs independent reference (${ref.meta.count} vectors, python ${ref.meta.python} mpmath ${ref.meta.mpmath})`);
let agree = 0, fa = 0, fr = 0, un = 0;
const supRows: unknown[] = [];
for (const v of ref.vectors) {
  const a = Number(v.alpha);
  const n = BigInt(v.n);
  const c = n <= 1n ? certifySpan(1, Number(n), a) : certifyN(n, a);
  // minimal precision actually required: rerun from 8 bits
  const cMin = n <= 1n ? c : certifyN(n, a, { startBits: 8, maxBits: 1 << 16 });
  const need = Math.max(cMin.first?.bits ?? 0, cMin.last?.bits ?? 0);
  let m: string;
  if (c.verdict === 'UNRESOLVED') { un++; m = 'UNRESOLVED'; }
  else if ((c.verdict === 'ACCEPT') === v.refAccept) { agree++; m = 'AGREE'; }
  else if (c.verdict === 'ACCEPT') { fa++; m = 'FALSE_ACCEPT'; }
  else { fr++; m = 'FALSE_REJECT'; }
  const sideOk = n <= 1n || (c.first!.ok === v.refFirstOk && c.last!.ok === v.refLastOk);
  if (m !== 'AGREE' || !sideOk) failures++;
  supRows.push({ id: v.id, n: v.n, alpha: v.alpha, ref: v.refAccept ? 'ACCEPT' : 'REJECT', proto: c.verdict, reason: c.reason,
    first: c.first ? `${c.first.method}@${c.first.bits}` : '-', last: c.last ? `${c.last.method}@${c.last.bits}` : '-',
    minBitsFrom8: need, relGapLog2: v.relGapLog2 ?? null, match: m, sideOk });
}
writeFileSync(new URL('supp-vectors-out.json', OUT), JSON.stringify(supRows, null, 1));
say(`agree=${agree} falseAccept=${fa} falseReject=${fr} unresolved=${un} sideMismatch=${supRows.filter((r: any) => !r.sideOk).length}`);
const hard = (supRows as any[]).filter((r) => r.relGapLog2 !== null).sort((x, y) => x.relGapLog2 - y.relGapLog2).slice(0, 8);
for (const r of hard) say(`  hard: ${r.id} alpha=${r.alpha} relGap=2^${r.relGapLog2.toFixed(2)} minBitsFrom8=${r.minBitsFrom8} proto=${r.proto}`);

// ---------- 2. equality experiments ----------
say('# equality experiments');
// 2a. in-domain: proof says no equality; the knife-edge vectors above are the closest found.
// 2b. out-of-domain n = 2^53 (one beyond MAX_SAFE_INTEGER+1), alpha = 1: both spans are EXACTLY 2^-53.
const N53 = 1n << 53n;
const eq = certifyN(N53, 1, { startBits: 128, maxBits: 4096 });
say(`n=2^53 alpha=1 (OUT OF DOMAIN, true equality on both sides): verdict=${eq.verdict} first=${eq.first!.method}@${eq.first!.bits} last=${eq.last!.method}@${eq.last!.bits}`);
say('  -> first side hits equality via exact rational path (accepted); last side cannot separate an exact zero by intervals: UNRESOLVED.');
say('  -> confirms that termination in-domain relies on ANALYSIS section 4 (equality unreachable), and that UNRESOLVED is reported, not guessed.');
if (eq.first!.ok !== true || eq.last!.ok !== null) failures++;
// 2c. public API rejects that input as out of schema domain
const eqApi = certifySpan(1, 2 ** 53, 1);
say(`certifySpan(1, 2^53, 1) -> ${eqApi.verdict}/${eqApi.reason}`);
if (eqApi.reason !== 'OUT_OF_DOMAIN') failures++;

// ---------- 3. extreme / domain inputs ----------
say('# domain inputs');
const dom: Array<[string, number, number, number, string]> = [
  ['minG>maxG', 5, 3, 1, 'ACCEPT'],
  ['n=1', 7, 7, 5e-324, 'ACCEPT'],
  ['alpha=0', 1, 2, 0, 'REJECT'],
  ['alpha=-0', 1, 2, -0, 'REJECT'],
  ['alpha<0', 1, 2, -1, 'REJECT'],
  ['alpha=NaN', 1, 2, NaN, 'REJECT'],
  ['alpha=Inf', 1, 2, Infinity, 'REJECT'],
  ['maxG unsafe', 1, 2 ** 53, 1, 'REJECT'],
  ['minG fractional', 1.5, 3, 1, 'REJECT'],
  ['full range n=2^53-1, alpha=1', 1, Number.MAX_SAFE_INTEGER, 1, 'ACCEPT'],
];
for (const [id, a, b, al, exp] of dom) {
  const c = certifySpan(a, b, al);
  const ok = c.verdict === exp;
  if (!ok) failures++;
  say(`${ok ? 'PASS' : 'FAIL'} ${id}: ${c.verdict}/${c.reason}`);
}

// ---------- 4. budget experiments ----------
say('# budget experiments');
// hardest vector that actually needs the interval path (rational pre-screen not sufficient)
const knife = (supRows as any[]).filter((r) => r.relGapLog2 !== null && r.minBitsFrom8 > 0).sort((x, y) => x.relGapLog2 - y.relGapLog2)[0];
for (const b of [{ startBits: 8, maxBits: 16 }, { startBits: 8, maxBits: 32 }, { startBits: 8, maxBits: 64 }, { startBits: 8, maxBits: 128 }] as Budget[]) {
  const c = certifyN(BigInt(knife.n), Number(knife.alpha), b);
  say(`hardest(${knife.id}) budget ${b.startBits}..${b.maxBits}: ${c.verdict}/${c.reason} first=${c.first!.method}@${c.first!.bits} last=${c.last!.method}@${c.last!.bits} esc=${Math.max(c.first!.escalations, c.last!.escalations)}`);
}
// ISS-007 point under tiny budgets
for (const b of [{ startBits: 8, maxBits: 32 }, { startBits: 8, maxBits: 64 }, { startBits: 8, maxBits: 128 }] as Budget[]) {
  const c = certifyN(2n, 6243314768165359, b);
  say(`ISS-007 n=2 alpha=6243314768165359 budget ${b.startBits}..${b.maxBits}: ${c.verdict}/${c.reason} last=${c.last!.method}@${c.last!.bits}`);
}
// default-budget headroom on all 4602 + supplementary: required bits from 8
const oracle = JSON.parse(readFileSync(new URL('../../../EVIDENCE/03-oracle/oracle-points.json', OUT), 'utf8'));
const hist: Record<number, number> = {};
let worst = { bits: 0, id: '' };
for (const p of oracle.points) {
  const c = certifyN(BigInt(p.n), Number(p.alpha), { startBits: 8, maxBits: 1 << 16 });
  for (const s of [c.first!, c.last!]) {
    if (s.method !== 'INTERVAL') continue;
    hist[s.bits] = (hist[s.bits] ?? 0) + 1;
    if (s.bits > worst.bits) worst = { bits: s.bits, id: `n=${p.n} alpha=${p.alpha} kind=${p.kind}` };
  }
}
say(`4602 interval sides: required-bits histogram (start 8) = ${JSON.stringify(hist)}; worst=${worst.bits} at ${worst.id}`);
say(`supplementary worst minBitsFrom8 = ${Math.max(...(supRows as any[]).map((r) => r.minBitsFrom8))}`);

say(`RESULT ${failures === 0 ? 'PASS' : 'FAIL'} failures=${failures}`);
writeFileSync(new URL('run-supp-out.txt', OUT), lines.join('\n') + '\n');
process.exitCode = failures === 0 ? 0 : 1;
