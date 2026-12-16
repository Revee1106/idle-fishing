// RED F02/R2: the old reservation wrote through a junction redirect without verification.
import { mkdtempSync, mkdirSync, symlinkSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { reserveUnit } from './apps/simulator/if-content-p1/s2/r1/cp1/run.ts';
const outer = mkdtempSync(join(tmpdir(), 'red-f02-'));
try {
  const evidence = join(outer, 'evidence');
  mkdirSync(evidence);
  const hijack = join(outer, 'hijack');
  mkdirSync(hijack);
  let linked = false;
  try { symlinkSync(hijack, join(evidence, 'runs'), 'junction'); linked = true; } catch { linked = false; }
  if (!linked) { console.log('SKIP: junction unavailable'); process.exit(0); }
  try {
    reserveUnit({ evidenceBase: evidence, unit: 'E02', runId: 'cp1-e02-jx', argvTemplate: ['node'],
      manifestHash: 'm', codeFingerprint: 'f', token: 'a'.repeat(32) });
    const wrote = existsSync(join(hijack, 'cp1-e02-jx', 'reserved.json'));
    console.log('RED confirmed: old reserveUnit succeeded through a junction; hijack write =', wrote);
    process.exitCode = 1;
  } catch (error) {
    console.log('UNEXPECTED reject:', error.message);
  }
} finally {
  rmSync(outer, { recursive: true, force: true });
}
