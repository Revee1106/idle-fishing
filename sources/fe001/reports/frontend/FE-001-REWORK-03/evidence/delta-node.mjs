import {test} from 'node:test';
import assert from 'node:assert/strict';
import {controlledApi,preview} from './controlled-api.mjs';
import {createProductionAppShell} from '../../../../tests/frontend/fe-001/.compiled/apps/game-client/assets/scripts/app/FormalAppEntry.js';
import {createExplicitDevMockShell, MockApplicationApi,createSampleOfflineReport} from '../../../../tests/frontend/fe-001/.compiled/apps/game-client/assets/scripts/testing/MockApplicationApi.js';
const start={type:'START_FISHING'}, stop={type:'STOP_FISHING'}, deleted={status:'DELETED'};
const failure=code=>({ok:false,error:{code,retryable:true}});
const success=revision=>({ok:true,data:{revision,changed:true,fishIds:[],objectIds:[],notices:[],goldDelta:'0'}});
const frozen=(p)=>({status:'FROZEN',reason:'TX_STATE_CORRUPT',confirmedFloor:'2',corruptMarkerPreview:p});
async function setup(init=true) {
  const f=controlledApi(new MockApplicationApi().read);
  const {controller:c,router}=createProductionAppShell(f.api);
  if(init) await c.initialize();
  return {...f,c,router};
}
test('X01 subscriber dispatch after completion keeps new owner lock',async()=>{
 const f=await setup();const a=f.c.dispatchCommand(start);let queued=false;
 f.c.subscribe(s=>{if(!queued && s.lastCommand && !s.commandInFlight){queued=true;void f.c.dispatchCommand(stop)}});
 f.publish({nextSeq:'5',revision:'11'});f.pending[0].resolve(success('11'));await a;
 void f.c.dispatchCommand(start);assert.deepEqual(f.calls.map(x=>x.arg.seq),['4','5']);
});
test('X02 STANDARD rereads a changed freeze reason before sending UI intent',async()=>{
 const f=await setup();f.publish({runState:'RECOVERING',persistence:{status:'FROZEN',reason:'IO_UNAVAILABLE',confirmedFloor:'1'}});
 assert.equal(f.c.getState().canRecoverStandard,true);f.state.persistence=frozen(preview('a'));
 void f.c.recoverStandard();assert.deepEqual(f.calls,[]);
});
test('X03 command, recovery and new-game gates exclude each other under live changes',async()=>{
 const f=await setup();const a=f.c.dispatchCommand(start);f.publish({runState:'DELETED',persistence:deleted});await f.c.startNewGame();
 f.publish({runState:'RECOVERING',persistence:frozen(preview('a'))});await f.c.confirmCorruptMarkerRecovery();await f.c.recoverStandard();
 assert.deepEqual(f.calls.map(x=>x.method),['dispatch']);f.pending[0].resolve(failure('BUSY'));await a;
});
test('X04 late recovery failure must not reactivate an obsolete preview',async()=>{
 const f=await setup();const a=preview('a'),b=preview('b'),c=preview('c');f.publish({runState:'RECOVERING',persistence:frozen(a)});
 const req=f.c.confirmCorruptMarkerRecovery(a.confirmation);f.publish({persistence:frozen(c)});
 f.pending[0].resolve({outcome:'FAILED',reason:'CONCURRENT_RECOVERY_STATE_CHANGED',corruptMarkerPreview:b});await req;
 const s=f.c.getState();assert.deepEqual([s.corruptMarkerPreview?.confirmation?.token,s.activeReconfirmationPrompt?.previewKey?.includes(b.confirmation.token) ?? false], [c.confirmation.token,false]);
});
