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
test('C04 failure subscriber dispatch after completion keeps new owner lock',async()=>{
 const f=await setup();const a=f.c.dispatchCommand(start);let queued=false;
 f.c.subscribe(s=>{if(!queued && s.lastCommand && !s.commandInFlight){queued=true;void f.c.dispatchCommand(stop)}});
 f.publish({nextSeq:'5',revision:'11'});f.pending[0].resolve(failure('STALE_REVISION'));await a;
 void f.c.dispatchCommand(start);assert.deepEqual(f.calls.map(x=>x.arg.seq),['4','5']);
});
