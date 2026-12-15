
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const root = 'reports/content/IF-CONTENT-P1-SIM/evidence/s1/';
const load = (name) => JSON.parse(readFileSync(root + 'runs/' + name + '/summary.json', 'utf8'));
const original = load('k3-m05-89');
const complete = load('k3-m05-89-r1');
for (const name of ['stop','auto']) {
  for (const field of ['state','physicalRevision','inventory','report','pauses','locked']) {
    assert.deepEqual(complete[name][field], original[name][field], name + ' 8h ' + field);
  }
}
assert.equal(complete.stop.manualRecovery.after.counts.successes,'31');
assert.equal(complete.bait.resumed.counts.baitUsed,'2');
assert.equal(complete.bait.resumed.selection.baitId,'bait.free');
assert.equal(complete.bait.purchase.goldDelta,original.bait.purchase.goldDelta);
const {sha256: a, elapsedMs: b, ...before} = load('k3-m06-89');
const {sha256: c, elapsedMs: d, ...after} = load('k3-m06-89-r1');
assert.deepEqual(before, after, 'reopen and offline report changed after trace instrumentation');
const audit = load('k3-m07-89-r2');
assert.equal(audit.status,'M07_PASS');
const groups = audit.past.flatMap(({groups}) => groups);
const count = groups.reduce((total, g) => ({
  ledger: total.ledger + g.ledgerEntries, terminals: total.terminals + g.terminals,
  fish: total.fish + g.fishIds, cancels: total.cancels + g.cancels, revisions: total.revisions + g.revisions,
}),{ledger:0,terminals:0,fish:0,cancels:0,revisions:0});
const physical = audit.past.flatMap(({path,physical}) => physical.map((item) => ({ path, ...item })));
const coverage = {
  status:'PASS', identicalEightHourBusinessResults:['STOP','SELL_NEW'],
  identicalRecoveryBusinessResults:true, persistedRecoveredCatch:complete.stop.manualRecovery.after.counts.successes,
  m05:{stop:{count:complete.stop.inventory.count,report:complete.stop.report,pauses:complete.stop.pauses},
    auto:{count:complete.auto.inventory.count,report:complete.auto.report,pauses:complete.auto.pauses},
    bait:complete.bait}, m06:{from:after.first, hidden:after.hidden, after:after.after, comparisons:after.comparisons, report:after.report},
  m07:{traceFiles:audit.past.length,groups:groups.length,count,physical,replay:audit.replay,zero:{species:audit.zero.zeroSpecies,
    grade:audit.zero.zeroGrade, adjacentProbability:audit.zero.adjacent.probability}},
};
writeFileSync(root+'k3/acceptance-summary.json',JSON.stringify(coverage,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:coverage.status, stopCount:coverage.m05.stop.count, autoGold:coverage.m05.auto.report.acc.newFishAutoSaleGold,
  persistedRecoveredCatch:coverage.persistedRecoveredCatch, recoveryRevisions:after.comparisons.map(({revision})=>revision),
  audit:coverage.m07.count, physicalFailures:physical.length, zeroControl:coverage.m07.zero}));

