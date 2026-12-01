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
test('C01 synchronous throw, rejection and successful retry',async()=>{
 const f=await setup(),original=f.api.dispatch;
 for(const throwing of [()=>{throw Error('sync')},()=>Promise.reject(Error('async'))]){
 f.api.dispatch=throwing;const res=await f.c.dispatchCommand(start);assert.equal(res.ok,false);assert.equal(f.c.getState().canDispatchBusinessCommands,true)}
 f.api.dispatch=original;const p=f.c.dispatchCommand(start);f.pending[0].resolve(success('11'));assert.equal((await p).ok,true);
});
test('C02 pending initialization shares eventual result and destroy closes it',async()=>{
 const f=await setup(false);f.api.initialize=()=>f.waiting('initialize');const p=f.c.initialize(),q=f.c.initialize();f.c.destroy();f.pending[0].resolve({ok:true,data:{state:'RUNNING',revision:'10',reportIds:[]}});
 const a=await p,b=await q;assert.deepEqual(a,b);assert.equal(a.ok,false);assert.equal(f.calls.length,1);
});
test('C03 STANDARD late failure cannot restore a preview after READY',async()=>{
 const f=await setup();f.publish({runState:'RECOVERING',persistence:{status:'FROZEN',reason:'IO_UNAVAILABLE',confirmedFloor:'1'}});
 const p=f.c.recoverStandard();f.publish({runState:'RUNNING',persistence:f.ready});f.pending[0].resolve({outcome:'FAILED',reason:'CONCURRENT_RECOVERY_STATE_CHANGED',corruptMarkerPreview:preview('b')});await p;
 assert.deepEqual([f.c.getState().activeReconfirmationPrompt,f.c.getState().corruptMarkerPreview,f.calls.length],[null,null,1]);
});