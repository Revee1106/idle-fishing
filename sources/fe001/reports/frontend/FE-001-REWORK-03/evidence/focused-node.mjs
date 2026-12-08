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
test('Z01 STANDARD after operation-start notification uses current persistence',async()=>{
 const f=await setup();f.publish({runState:'RECOVERING',persistence:{status:'FROZEN',reason:'IO_UNAVAILABLE',confirmedFloor:'1'}});
 let changed=false;f.c.subscribe(s=>{if(s.recoveryInFlight&&!changed){changed=true;f.publish({persistence:frozen(preview('b'))});}});
 const req=f.c.recoverStandard();const calls=[...f.calls];for(const p of f.pending)p.resolve({outcome:'FAILED',reason:'TX_STATE_CORRUPT'});await req;
 assert.equal(changed,true);assert.deepEqual(calls,[]);
});
test('Z02 dispatch rechecks state at synchronous publish boundary',async()=>{
 const f=await setup();let changed=false;f.c.subscribe(s=>{if(s.commandInFlight&&!changed){changed=true;f.publish({runState:'BACKGROUND'});}});
 const p=f.c.dispatchCommand(start);const calls=[...f.calls];for(const op of f.pending)op.resolve(failure('BUSY'));await p;
 assert.equal(changed,true);assert.deepEqual(calls,[]);
});
test('Z03 single read exception on completion leaves an operable projection',async()=>{
 const f=await setup();const req=f.c.dispatchCommand(start);const normal=f.api.read.commandMetadata;let once=true;f.api.read.commandMetadata=()=>{if(once){once=false;throw new Error('transient read')}return normal()};
 f.pending[0].resolve(success('11'));await req;const s=f.c.getState();const projection={busy:s.commandInFlight,can:s.canDispatchBusinessCommands};
 f.publish({revision:'12',nextSeq:'6'});console.log('Z03 after normal update',f.c.getState().canDispatchBusinessCommands);
 assert.deepEqual(projection,{busy:false,can:true});
});
for(const state of ['READY','DELETED'])test('Z04-'+state+' later persistence wins over recovery report',async()=>{
 const f=await setup(),a=preview('a'),b=preview('b');f.publish({runState:'RECOVERING',persistence:frozen(a)});
 const p=f.c.confirmCorruptMarkerRecovery(a.confirmation);f.publish({runState:state==='READY'?'RUNNING':'DELETED',persistence:state==='READY'?f.ready:deleted});
 f.pending[0].resolve({outcome:'FAILED',reason:'CONCURRENT_RECOVERY_STATE_CHANGED',corruptMarkerPreview:b});await p;
 assert.deepEqual([f.c.getState().corruptMarkerPreview,f.c.getState().activeReconfirmationPrompt,f.calls.length],[null,null,1]);
});
test('Z05 success releases only its owner under cross-operation reentry',async()=>{
 const f=await setup();let once=false,other;const req=f.c.dispatchCommand(start);
 f.publish({runState:'DELETED',persistence:deleted});f.c.subscribe(s=>{if(!once&&!s.commandInFlight&&s.lastCommand){once=true;other=f.c.startNewGame();}});
 f.pending[0].resolve(success('11'));await req;void f.c.startNewGame();assert.deepEqual(f.calls.map(p=>p.method),['dispatch','startNewGame']);
 f.pending[1].resolve(failure('BUSY'));await other;assert.equal(f.c.getState().canStartNewGame,true);
});test('Z06 reentrant initialize shares outcome of pending initialization',async()=>{
 const f=await setup(false); f.api.initialize=()=>f.waiting('initialize');let second;f.c.subscribe(s=>{if(s.initInFlight&&!second)second=f.c.initialize()});
 const first=f.c.initialize();f.pending[0].resolve({ok:true,data:{state:'RUNNING',revision:'10',reportIds:[]}});const a=await first,b=await second;
 assert.equal(f.calls.length,1);assert.deepEqual(b,a);
});
test('Z07 new-game live double deletion during synchronous notification',async()=>{
 const f=await setup();f.publish({runState:'DELETED',persistence:deleted});let changed=false;f.c.subscribe(s=>{if(s.startNewGameInFlight&&!changed){changed=true;f.publish({runState:'RECOVERING',persistence:frozen(preview('c'))})}});
 const req=f.c.startNewGame();const calls=[...f.calls];for(const p of f.pending)p.resolve(failure('BUSY'));await req;assert.deepEqual(calls,[]);
});
test('Z08 confirmation identity changes during publish',async()=>{
 const f=await setup(),a=preview('a'),b=preview('b');f.publish({runState:'RECOVERING',persistence:frozen(a)});let changed=false;f.c.subscribe(s=>{if(s.recoveryInFlight&&!changed){changed=true;f.publish({persistence:frozen(b)})}});
 const req=f.c.confirmCorruptMarkerRecovery(a.confirmation);const calls=[...f.calls];for(const p of f.pending)p.resolve({outcome:'FAILED',reason:'CONCURRENT_RECOVERY_STATE_CHANGED',corruptMarkerPreview:b});await req;assert.deepEqual(calls,[]);
});
test('Z09 one transient persistence read fault in post-recovery projection',async()=>{
 const f=await setup();f.publish({runState:'RECOVERING',persistence:{status:'FROZEN',reason:'IO_UNAVAILABLE',confirmedFloor:'1'}});const p=f.c.recoverStandard();const normal=f.api.read.persistence;let n=0;
 f.api.read.persistence=()=>{if(++n===2)throw Error('transient persistence read');return normal()};f.pending[0].resolve({outcome:'FAILED',reason:'IO_UNAVAILABLE'});const answer=await p;
 const s=f.c.getState();console.log('Z09 result, projection',answer,s.recoveryInFlight,s.canRecoverStandard);
 f.publish({});assert.equal(f.c.getState().canRecoverStandard,true);assert.deepEqual([s.recoveryInFlight,s.canRecoverStandard],[false,true]);
});
