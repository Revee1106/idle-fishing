import assert from 'node:assert/strict';
import test from 'node:test';
import {setImmediate as nextTurn} from 'node:timers/promises';
import {controlledApi} from './controlled-api.mjs';
import {createProductionAppShell} from '../../../../tests/frontend/fe-001/.compiled/apps/game-client/assets/scripts/app/FormalAppEntry.js';
import {MockApplicationApi} from '../../../../tests/frontend/fe-001/.compiled/apps/game-client/assets/scripts/testing/MockApplicationApi.js';

const ok = {ok:true,data:{state:'RUNNING',revision:'10',reportIds:[]}};
const failure = {ok:false,error:{code:'SAVE_IO',retryable:true}};
const commandOk = {ok:true,data:{revision:'11',changed:true,fishIds:[],objectIds:[],notices:[],goldDelta:'0'}};
function setup() {
  const f=controlledApi(new MockApplicationApi().read);
  return {...f, c:createProductionAppShell(f.api).controller};
}
for(const [field,failures] of [['persistence',1],['commandMetadata',1],['commandMetadata',Infinity],['player',1]]) {
  test('completion '+field+' failures='+failures, async()=>{
    const f=setup();await f.c.initialize();
    const recovery=field==='persistence';
    if(recovery)f.publish({runState:'RECOVERING',persistence:{status:'FROZEN',reason:'IO_UNAVAILABLE',confirmedFloor:'1'}});
    const op=recovery?f.c.recoverStandard():f.c.dispatchCommand({type:'START_FISHING'});
    const receipt=recovery?{outcome:'FAILED',reason:'IO_UNAVAILABLE'}:commandOk;
    const original=f.api.read[field];let reads=0,throws=0;
    f.api.read[field]=(...args)=>{reads++;if(reads<=failures){throws++;throw Error('counted '+field)}return original(...args)};
    f.pending[0].resolve(receipt);
    assert.deepEqual(await op,receipt);const s=f.c.getState();
    assert.equal(throws,failures===Infinity?2:1);
    assert.equal(reads,field==='player'?1:2);
    assert.equal(s.commandInFlight||s.recoveryInFlight,false);
    if(failures===Infinity){
      assert.deepEqual([s.canDispatchBusinessCommands,s.canRecoverStandard,s.canConfirmCorruptMarker,s.canStartNewGame],[false,false,false,false]);
      assert.match(s.lastError.detail,/READ_PROJECTION_UNAVAILABLE/);
    }else assert.equal(recovery?s.canRecoverStandard:s.canDispatchBusinessCommands,true);
    if(!recovery) assert.equal(s.lastCommand.ok,true);
    if(field==='player')assert.equal(s.player,null);
    f.api.read[field]=original;f.publish({});
    assert.equal(recovery?f.c.getState().canRecoverStandard:f.c.getState().canDispatchBusinessCommands,true);
    assert.equal(f.calls.length,1);
    console.log({field,reads,throws,calls:f.calls.length,receipt});f.c.destroy();
  });
}
for(const outcome of ['success','failure','reject'])test('destroy while underlying init pending: '+outcome,async()=>{
  const f=setup();f.api.initialize=()=>f.waiting('initialize');let second;
  f.c.subscribe(s=>{if(s.initInFlight&&!second)second=f.c.initialize()});
  const first=f.c.initialize();assert.ok(second);assert.equal(f.calls.length,1);
  let delivered=0;const results=Promise.all([first,second].map(p=>p.then(x=>{delivered++;return x})));
  f.c.destroy();const atDestroy=f.c.getState();await nextTurn();
  assert.equal(delivered,0);assert.equal(f.listeners.size,0);
  if(outcome==='reject')f.pending[0].reject(Error('late rejection'));
  else f.pending[0].resolve(outcome==='success'?ok:failure);
  const [a,b]=await results;assert.deepEqual(a,b);assert.equal(a.error.detail,'SHELL_DESTROYED');
  assert.equal(f.c.getState(),atDestroy);assert.equal(delivered,2);
  console.log({outcome,deliveredBeforeApiSettlement:0,deliveredAfterApiSettlement:delivered,result:a});
});
test('destroy in synchronous INIT publication',async()=>{
  const f=setup();f.api.initialize=()=>f.waiting('initialize');let second;
  f.c.subscribe(s=>{if(s.initInFlight&&!second){second=f.c.initialize();f.c.destroy()}});
  const first=f.c.initialize();const [a,b]=await Promise.all([first,second]);
  assert.deepEqual(a,b);assert.equal(a.error.detail,'SHELL_DESTROYED');assert.equal(f.calls.length,0);
});
test('live shell shares async rejection and starts next initialization',async()=>{
  const f=setup();f.api.initialize=()=>f.waiting('initialize');
  const first=f.c.initialize(),second=f.c.initialize();f.pending[0].reject(Error('async init fault'));
  const [a,b]=await Promise.all([first,second]);assert.deepEqual(a,b);assert.equal(a.ok,false);
  assert.match(a.error.detail,/INIT_EXCEPTION/);assert.equal(f.c.getState().initInFlight,false);
  const next=f.c.initialize();f.pending[1].resolve(ok);assert.deepEqual(await next,ok);assert.equal(f.calls.length,2);f.c.destroy();
});
