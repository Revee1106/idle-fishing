// Run: node --test ./output/probe-be009.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID, createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createProductionFishingEngine } from '../be009/packages/game-core/src/engine/index.ts';
import { createPersistentGameApplication } from '../be009/packages/game-application/src/index.ts';
import { slots, generationPath, historyPath, transactionPath, decodeSlot, parseHistory } from '../be009/packages/game-application/src/save-format.ts';
import { commandConfig, unwrap, versionsFor } from '../be009/tests/backend/be-008/fixtures.ts';
import { openNodeStore } from '../be009/tests/backend/be-009/node-store.ts';

const output = fileURLToPath(new URL('./be009-life/', import.meta.url));
const domain = 'fc-probe-be009';
const config = commandConfig();
const versions = versionsFor(config);
const start = config.world.anchorRealMs;
const core = createProductionFishingEngine();

test('BE-009 physical LIFE-T01/T03 evidence, unchanged original test separately verified', async () => {
  const root = fileURLToPath(new URL('../probe-saves-be009/', import.meta.url));
  const storage = await openNodeStore(root);
  let wall = start;
  let hide;
  const trace = [];
  const app = createPersistentGameApplication({
    versions, engine: {...core, advanceUntil(state,target,context) {
      if (context.mode === 'OFFLINE' && !hide) {
        trace.push({event:'HIDE-during-OFFLINE',wall,target});
        hide = app.onHide();
      }
      return core.advanceUntil(state,target,context);
    }},
    storage, storageDomain:domain,
    identity:{newId:randomUUID,seed32:()=>89}, clock:{wallNowMs:()=>wall,monotonicNowMs:()=>0},
  });

  async function capture(step) {
    const dir=join(output,step);
    await mkdir(dir,{recursive:true});
    const digests={};
    for (const name of [generationPath,historyPath,transactionPath,...slots]) {
      let bytes;
      try { bytes=await readFile(join(root,name)); }
      catch(e) { if(e.code==='ENOENT') continue; throw e; }
      await writeFile(join(dir,name),bytes,{flag:'wx'});
      digests[name]=createHash('sha256').update(bytes).digest('hex');
    }
    const history=parseHistory(await storage.files.read(historyPath),domain);
    for (const [i,name] of slots.entries()) {
      const slot=decodeSlot(i,await storage.files.read(name),versions,'RELEASE');
      if(slot.kind==='VALID' && slot.envelope.revision===history.revision && slot.envelope.sha256===history.candidate){
        trace.push({step,wall,digests,state:slot.state});
        return slot.state;
      }
    }
    assert.fail('confirmed slot missing');
  }

  unwrap(await app.initialize());
  unwrap(await app.onHide());
  const hidden=await capture('unlocked');
  assert.equal(hidden.offline.target,undefined);
  wall=start+6_000;
  trace.push({event:'SHOW',wall});
  unwrap(await app.onShow());
  unwrap(await hide);
  const locked=await capture('interrupted');
  assert.equal(locked.offline.target,start+6_000);
  assert.equal(Object.keys(locked.reports).length,0);
  wall=start+15_000;
  trace.push({event:'SHOW',wall});
  unwrap(await app.onShow());
  const final=await capture('final');
  const report=Object.values(final.reports)[0];
  assert.equal(Object.keys(final.reports).length,1);
  assert.equal(report.sessionId,hidden.offline.id);
  assert.equal(report.acc.pausedMs,6_000);
  assert.equal(report.endedAt,start+15_000);
  await writeFile(join(output,'trace.json'),JSON.stringify(trace,null,2),{flag:'wx'});
});
