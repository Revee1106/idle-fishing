// B-D01: performance of the shadow prototype. Single process, Node 24, process.hrtime.bigint.
// Usage (single line): node reports/design/BE-002-B/company/B-D01/evidence/run-perf.ts
import { readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { certifyN, clearConstantCache, type Budget } from './proto-span.ts';

const OUT = new URL('./', import.meta.url);
const lines: string[] = [];
const say = (s: string) => { lines.push(s); console.log(s); };
const ms = (ns: bigint) => Number(ns) / 1e6;

say(`node ${process.version} v8 ${process.versions.v8} ${os.platform()} ${os.release()} cpu="${os.cpus()[0].model}" x${os.cpus().length} mem=${(os.totalmem() / 2 ** 30).toFixed(1)}GiB`);

function bench(label: string, cases: Array<[bigint, number]>, runs: number, cold: boolean, budget?: Budget) {
  const per: number[] = [];
  let slowest = { t: 0, i: -1 };
  let maxBits = 0, esc = 0, unres = 0;
  const t0 = process.hrtime.bigint();
  for (let r = 0; r < runs; r++) {
    for (let i = 0; i < cases.length; i++) {
      if (cold) clearConstantCache();
      const s = process.hrtime.bigint();
      const c = certifyN(cases[i][0], cases[i][1], budget);
      const d = ms(process.hrtime.bigint() - s);
      per.push(d);
      if (d > slowest.t) slowest = { t: d, i };
      if (r === 0) {
        maxBits = Math.max(maxBits, c.first!.bits, c.last!.bits);
        esc += Math.max(c.first!.escalations, c.last!.escalations) > 0 ? 1 : 0;
        if (c.verdict === 'UNRESOLVED') unres++;
      }
    }
  }
  const total = ms(process.hrtime.bigint() - t0);
  per.sort((a, b) => a - b);
  const p = (q: number) => per[Math.min(per.length - 1, Math.floor(q * per.length))];
  const sc = cases[slowest.i];
  say(`${label}: calls=${per.length} (inputs=${cases.length} x runs=${runs}) cold=${cold} total=${total.toFixed(2)}ms avg=${(total / per.length).toFixed(4)}ms p50=${p(0.5).toFixed(4)} p99=${p(0.99).toFixed(4)} max=${slowest.t.toFixed(4)}ms slowest=(n=${sc[0]},alpha=${sc[1]}) maxBits=${maxBits} escalatedInputs=${esc} unresolved=${unres}`);
}

const oracle = JSON.parse(readFileSync(new URL('../../../EVIDENCE/03-oracle/oracle-points.json', OUT), 'utf8'));
const all: Array<[bigint, number]> = oracle.points.map((p: any) => [BigInt(p.n), Number(p.alpha)]);
const supp = JSON.parse(readFileSync(new URL('ref-supplementary.json', OUT), 'utf8')).vectors
  .filter((v: any) => BigInt(v.n) >= 2n).map((v: any) => [BigInt(v.n), Number(v.alpha)] as [bigint, number]);
const hard = JSON.parse(readFileSync(new URL('ref-supplementary.json', OUT), 'utf8')).vectors
  .filter((v: any) => v.id.startsWith('hard-')).map((v: any) => [BigInt(v.n), Number(v.alpha)] as [bigint, number]);

// warm-up (JIT), not measured
for (let i = 0; i < 3; i++) for (const c of all) certifyN(c[0], c[1]);

bench('ordinary-valid', [[100n, 1], [1000n, 2.5], [11n, 0.5], [5000n, 3]], 2000, false);
bench('ordinary-invalid', [[1000n, 0.01], [2n, 1e17], [100n, 1e-5], [11n, 1e300]], 2000, false);
bench('knife-edge (ISS-007/008 + 13 mismatches)', [[2n, 6243314768165358], [2n, 6243314768165359], [2n, 6243314768165360], [11n, 858477780502744], [11n, 858477780502745], [11n, 858477780502744.9], [11n, 0.06527229469126976], [100n, 90525377609554.86], [100n, 0.12535577716556084], [1000n, 9011705859021.717], [2n, 0.018867924528301886]], 500, false);
bench('knife-edge cold constants', [[2n, 6243314768165359], [11n, 0.06527229469126976]], 200, true);
bench('hard-search vectors (relGap<=2^-64)', hard, 200, false);
bench('4602 batch', all, 5, false);
bench('4602 batch cold constants per call', all, 1, true);
bench('supplementary batch', supp, 20, false);
bench('forced max precision (start=4096)', [[2n, 6243314768165359], [11n, 0.06527229469126976]], 50, false, { startBits: 4096, maxBits: 4096 });
bench('forced escalation 8->128', [[2n, 6243314768165359], [11n, 0.06527229469126976]], 500, false, { startBits: 8, maxBits: 128 });
bench('budget exhaustion (n=2^53, alpha=1, out of domain, max 4096)', [[1n << 53n, 1]], 20, false);
// n reuse: same n, many alphas (config with many bands sharing a range)
const reuse: Array<[bigint, number]> = [];
for (let i = 0; i < 1000; i++) reuse.push([1000n, 0.1 + i * 0.01]);
bench('n reuse (n=1000, 1000 alphas)', reuse, 5, false);

writeFileSync(new URL('run-perf-out.txt', OUT), lines.join('\n') + '\n');
