
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const root='reports/content/IF-CONTENT-P1-SIM/evidence/s1/';
const read=(p)=>JSON.parse(readFileSync(root+'runs/'+p,'utf8'));
const probeText=readFileSync(root+'runs/k1-m01/seed89-a.jsonl','utf8').trimEnd();
const smoke=JSON.parse(probeText.slice(probeText.lastIndexOf('\n')+1)).summary;
const g=[89,1].map(seed=>read('k2-growth-'+seed+'/summary.json'));
const positions=read('k2-positions-89-r1/summary.json').rows;
function checkOpening(view, first, charges, gold, outcomes, seed) {
  assert(view && view.xp !== '0');
  assert(first !== null && first <= 600_000);
  const reward=charges.filter(x=>x.reason==='ACHIEVEMENT'&&x.delta==='5');
  assert.equal(reward.length,1);
  assert.equal(view.claims.filter(k=>k==='["achievement","ach.first.catch"]').length,1);
  assert.equal(view.counts.baitUsed,'0');
  assert.deepEqual(view.baitStock,{});
  assert(BigInt(gold)>0n);
  const success=outcomes.filter(x=>x.outcome==='SUCCESS').length;
  const fail=outcomes.filter(x=>x.outcome==='FAILURE').length;
  const empty=outcomes.filter(x=>x.outcome==='EMPTY').length;
  const replacement=outcomes.filter(x=>x.outcome==='REPLACEMENT').length;
  assert(success>0);
  return { seed, first, xp: view.xp, level: view.level, gold, success, fail, empty, replacement,
    attempts: view.counts.attempts, weightG:view.counts.caughtWeightG, activeMs:view.activeMs,
    fishBiteSuccessRate:success/(success+fail), goldReward:reward[0], terminalCyclesMs:outcomes.map(x=>x.activeElapsedMs) };
}
assert.equal(smoke.beforeStop.counts.attempts, smoke.afterStop.counts.attempts);
assert.equal(smoke.beforeStop.xp,smoke.afterStop.xp);
assert(g.some(s=>s.status==='COMPLETE'&&s.purchase&&s.unlock&&s.saleInReservoir));
for(const sample of g) {
  assert(sample.final.activeMs <= 28_800_000 && sample.final.cursor <= 86_400_000 && +sample.final.terminal <= 2000);
  if (sample.status==='COMPLETE') {
    assert.equal(BigInt(sample.purchase.before)-BigInt(sample.purchase.after),160n);
    assert.equal(BigInt(sample.unlock.before)-BigInt(sample.unlock.after),600n);
    assert(+sample.unlock.level>=8);
    assert(BigInt(sample.saleInReservoir.gold)>0n);
  }
}
assert.equal(new Set(positions.map(p=>p.positionId)).size,9);
for(const row of positions) {
  assert.equal(row.status,'NATURAL_SUCCESS');
  assert(row.pair.selection.baitId==='bait.free' && row.admission.allowed && +row.sell.gold>0);
  assert(row.plans.some(p=>p.attemptId===row.sell.attemptId && p.physicalPass && p.probability>0));
}
assert(positions.find(p=>p.positionId==='pos.r5').recordExcluded);
const summary={
  m02: [
    {...checkOpening(smoke.beforeStop,smoke.firstCatchMs,smoke.firstCatchEntries,smoke.beforeStop.gold,smoke.settlements,89),
      firstSaleMs:smoke.firstSaleMs, firstLevelObservedMs:smoke.firstLevelMs, stoppedNoNewAttempts:true },
    {...checkOpening(g[1].opening,g[1].firstCatchMs,g[1].firstCatchEntries,g[1].opening.gold,g[1].openingOutcomes,1),
      firstSaleMs:g[1].firstSaleMs,firstLevelMs:g[1].firstLevelMs,stoppedNoNewAttempts:'89 dedicated stop witness'},
  ],
  m03:g.map(({seed,status,exitReason,firstCatchMs,firstLevelMs,firstSaleMs,purchase,unlock,saleInReservoir,goldDeltas,saleCount,final,elapsedMs})=>
    ({seed,status,exitReason,firstCatchMs,firstLevelMs,firstSaleMs,purchase,unlock,saleInReservoir,goldDeltas,saleCount,final,elapsedMs})),
  m04:positions.map(({positionId,geometry,origin,before,pair,admission,attempts,sell,plans,recordExcluded})=>
    ({positionId,geometry,origin,level:before.level,pair,admission,attempts,sell,bite:plans.find(x=>x.attemptId===sell.attemptId),recordExcluded})),
};
writeFileSync(root+'k2/acceptance-summary.json',JSON.stringify(summary,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({m02:summary.m02.map(({seed,first,level,xp,gold,success,fail,empty,replacement})=>({seed,first,level,xp,gold,success,fail,empty,replacement})),
  m03:summary.m03.map(({seed,status,firstLevelMs,purchase,unlock,saleInReservoir,elapsedMs})=>({seed,status,firstLevelMs,purchase,unlock,saleInReservoir,elapsedMs})),
  m04:summary.m04.map(({positionId,origin,pair,sell})=>({positionId,origin,rod:pair.selection.rodId,line:pair.selection.lineId,sale:sell.gold})),
}));

