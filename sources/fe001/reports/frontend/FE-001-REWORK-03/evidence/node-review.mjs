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
for(const [id,second] of [['N01',start],['N02',stop]]) test(id+' pending command must not share seq',async()=>{
  const f=await setup(); void f.c.dispatchCommand(start); void f.c.dispatchCommand(second);
  assert.deepEqual(f.calls.map(x=>x.arg),[{seq:'4',expectedRevision:'10',command:start}]);
});
test('N03 old successful reply must preserve newest read projection',async()=>{
  const f=await setup(); const a=f.c.dispatchCommand(start);
  f.publish({revision:'11',nextSeq:'5'}); const b=f.c.dispatchCommand(stop);
  if(f.pending[1]) { f.publish({revision:'12',nextSeq:'6'}); f.pending[1].resolve(success('12')); await b; }
  else f.publish({revision:'12',nextSeq:'6'});
  f.pending[0].resolve(success('11')); await a;
  const s=f.c.getState(); assert.deepEqual([s.revision,s.player.revision],[f.state.revision,f.state.revision]);
});
test('N04 failure/new user intent reads fresh metadata without replay or asset delta',async()=>{
 const f=await setup(); const gold=f.c.getState().player.gold;
 for(const code of ['BUSY','STALE_REVISION','SAVE_UNCERTAIN']){
   const p=f.c.dispatchCommand(start); const n=f.calls.length;
   if(code==='SAVE_UNCERTAIN') f.publish({runState:'RECOVERING',persistence:{status:'FROZEN',reason:'PENDING_RECOVERY_REQUIRED',confirmedFloor:'1'}});
   f.pending.at(-1).resolve(failure(code)); await p;
   assert.equal(f.c.getState().lastCommand.errorCode,code); assert.equal(f.calls.length,n);
   if(code!=='SAVE_UNCERTAIN') assert.equal(f.c.getState().player.gold,gold);
   f.publish({runState:'RUNNING',persistence:f.ready,revision:'13',nextSeq:'6'});
 }
 assert.deepEqual(f.calls.map(x=>[x.arg.seq,x.arg.expectedRevision]),[['4','10'],['6','13'],['6','13']]);
});
test('N05 fixed revision state matrix and independent persistence gates',async()=>{
 const f=await setup();
 for(const r of ['INITIALIZING','MIGRATING','OFFLINE_SETTLING','RUNNING','BACKGROUND','RECOVERING','DELETED','ERROR']){
  f.publish({runState:r}); const s=f.c.getState(); assert.deepEqual([s.runState,s.revision,s.canDispatchBusinessCommands],[r,'10',r==='RUNNING']);
  if(r!=='RUNNING') await f.c.dispatchCommand(start);
 }
 f.publish({runState:'RUNNING',persistence:frozen(preview('a'))}); await f.c.dispatchCommand(start);
 assert.equal(f.calls.length,0);
});
test('N06 pending initialize should hold new business intent',async()=>{
 const f=await setup(false); f.api.initialize=()=>f.waiting('initialize'); const init=f.c.initialize();
 f.publish({}); void f.c.dispatchCommand(start);
 f.pending[0].resolve({ok:true,data:{state:'RUNNING',revision:'10',reportIds:[]}});await init;
 assert.deepEqual(f.calls.map(x=>x.method),['initialize']);
});
test('N07 explicit old credential with no confirmable preview is blocked locally',async()=>{
 const f=await setup(); const a=preview('a');
 f.publish({runState:'RECOVERING',persistence:frozen({canConfirmRecovery:false,domain:a.domain,identity:null,corruptMarkerSha256:a.corruptMarkerSha256,verifiedRevision:null,slotsSnapshotSha256:null,warning:'no verified slot'})});
 void f.c.confirmCorruptMarkerRecovery(a.confirmation); assert.deepEqual(f.calls,[]);
});
test('N08 explicit credential in RUNNING/READY is blocked locally',async()=>{
 const f=await setup(); void f.c.confirmCorruptMarkerRecovery(preview('a').confirmation); assert.deepEqual(f.calls,[]);
});
test('N09 unchanged applicable preview, repeated click, drift response, no automatic reconfirm',async()=>{
 const f=await setup(), a=preview('a'), b=preview('b');
 f.publish({runState:'RECOVERING',persistence:frozen(a)});
 const p=f.c.confirmCorruptMarkerRecovery(a.confirmation); const r=await f.c.confirmCorruptMarkerRecovery();
 assert.equal(r.reason,'PENDING_RECOVERY_REQUIRED');assert.deepEqual(f.calls[0].arg.confirmation,a.confirmation);
 f.publish({persistence:frozen(b)});f.pending[0].resolve({outcome:'FAILED',reason:'CONCURRENT_RECOVERY_STATE_CHANGED',corruptMarkerPreview:b});
 await p; assert.equal(f.calls.length,1);assert.equal(f.c.getState().lastRecovery.requiresReconfirmation,true);
});
test('N10 explicit stale credential after refreshed preview is rejected before send',async()=>{
 const f=await setup(), a=preview('a'), b=preview('b');
 f.publish({runState:'RECOVERING',persistence:frozen(a)});f.publish({persistence:frozen(b)});
 void f.c.confirmCorruptMarkerRecovery(a.confirmation);assert.deepEqual(f.calls,[]);
});
test('N11 new game single flight, forbidden states and successful projection',async()=>{
 const f=await setup();
 for(const reason of ['IO_UNAVAILABLE','REVISION_REGRESSION_PENDING_RECOVERY','INITIAL_COMMIT_STATE_UNAVAILABLE','TX_STATE_CORRUPT','SAVE_CORRUPT','VERSION_UNSUPPORTED']){
  f.publish({runState:'RECOVERING',persistence:{status:'FROZEN',reason,confirmedFloor:'2'}});await f.c.startNewGame();
 }
 for(const [runState,persistence] of [['DELETED',f.ready],['RUNNING',deleted]]){f.publish({runState,persistence});await f.c.startNewGame();}
 assert.equal(f.calls.length,0);
 f.publish({runState:'DELETED',persistence:deleted});const p=f.c.startNewGame();
 assert.equal((await f.c.startNewGame()).error.code,'BUSY');await f.c.dispatchCommand(start);
 f.publish({runState:'RUNNING',persistence:f.ready,revision:'0',nextSeq:'1'});
 f.pending[0].resolve({ok:true,data:{state:'RUNNING',identity:f.ready.identity,physicalRevision:'1',revision:'0'}});await p;
 assert.equal((await f.c.startNewGame()).error.code,'NO_CHANGE');assert.equal(f.calls.length,1);
});
test('N12 retryable new game refusal in DELETED restores rendered entry state',async()=>{
 const f=await setup();f.publish({runState:'DELETED',persistence:deleted});
 const p=f.c.startNewGame();f.pending[0].resolve(failure('BUSY'));await p;
 const s=f.c.getState();assert.deepEqual([s.startNewGameInFlight,s.canStartNewGame],[false,true]);
});
test('N13 pending new game holds commands across pre-reply publication',async()=>{
 const f=await setup();f.publish({runState:'DELETED',persistence:deleted});void f.c.startNewGame();
 f.publish({runState:'RUNNING',persistence:f.ready,revision:'0',nextSeq:'1'});void f.c.dispatchCommand(start);
 assert.deepEqual(f.calls.map(x=>x.method),['startNewGame']);
});
test('N14 lifecycle cleanup across command, initialize, new game and recovery',async()=>{
 for(const action of ['command','recovery','new','init']){
  const f=await setup(action!=='init');
  let p;
  if(action==='recovery'){f.publish({runState:'RECOVERING',persistence:frozen(preview('a'))});p=f.c.confirmCorruptMarkerRecovery();}
  if(action==='new'){f.publish({runState:'DELETED',persistence:deleted});p=f.c.startNewGame();}
  if(action==='command')p=f.c.dispatchCommand(start);
  if(action==='init'){f.api.initialize=()=>f.waiting('initialize');p=f.c.initialize();}
  let count=0;f.c.subscribe(()=>count++);const late=[...f.listeners][0];f.c.destroy();f.c.destroy();const old=f.c.getState();
  late({runState:'RUNNING',persistence:f.ready,revision:'99',reasons:[]});f.pending[0].resolve(action==='recovery'?{outcome:'FAILED',reason:'IO_UNAVAILABLE'}:failure('BUSY'));await p;
  assert.equal(f.listeners.size,0);assert.equal(count,0);assert.equal(f.c.getState(),old);
 }
});
test('N15 notices, repeated report reads, listener isolation and unsubscribe',async()=>{
 const f=await setup();let count=0;f.c.subscribe(()=>{throw Error('listener fixture');});const u=f.c.subscribe(()=>count++);
 const ov={code:'BAIT_REWARD_OVERFLOW',baitId:'bait.a',granted:'1',overflow:'2'};
 const report=createSampleOfflineReport('review-report',{'bait.a':{granted:'1',overflow:'2'}});
 f.api.read.reports=()=>({ok:true,data:{items:[report],revision:f.state.revision,total:1}});
 f.publish({},[{kind:'BAIT_OVERFLOW',...ov}]);f.publish({});const p=f.c.dispatchCommand(start);
 const r=success('10');r.data.baitOverflow=[ov];r.data.notices=[ov.code];f.pending[0].resolve(r);await p;
 assert.deepEqual(f.c.getState().notices.map(x=>x.source),['SUBSCRIPTION','COMMAND_REPLY']);
 assert.equal(f.c.getState().offlineOverflowSummary.length,1);assert.equal(f.calls.length,1);
 assert.ok(count>0);assert.ok(f.c.getListenerErrorCount()>0);const n=count;u();u();f.publish({});assert.equal(n,count);
});
test('N16 unbound production shell / invalid Mock opt-in',async()=>{
 const {controller:c}=createProductionAppShell(null);assert.equal(c.getState().player,null);assert.equal((await c.initialize()).ok,false);assert.equal((await c.dispatchCommand(start)).ok,false);
 for(const opt of [undefined,{}, {explicitDevMock:false},{explicitDevMock:1}]) assert.throws(()=>createExplicitDevMockShell(opt));
});
test('N17 disposed page context stays disposed after navigating back to same page ID',async()=>{
 const {router:r}=await setup();let old;let cleaned=0;
 r.register({id:'home',onEnter:ctx=>{old??=ctx;}});r.register({id:'reports',onEnter(){}});
 assert.equal(r.navigate('unknown'),false);r.navigate('home');r.navigate('home');assert.equal(r.getStack().length,1);r.navigate('reports');
 assert.ok(old.isDisposed());r.back();old.trackCleanup(()=>cleaned++);
 assert.deepEqual([old.isDisposed(),cleaned],[true,1]);
});
test('N18 current command metadata is BACKGROUND while delivery to UI is pending',async()=>{
 const f=await setup();Object.assign(f.state,{runState:'BACKGROUND'});void f.c.dispatchCommand(start);
 assert.deepEqual(f.calls,[]);
});
test('N19 current ReadApi has left DELETED before next UI notification',async()=>{
 const f=await setup();f.publish({runState:'DELETED',persistence:deleted});
 Object.assign(f.state,{runState:'RECOVERING',persistence:{status:'FROZEN',reason:'PENDING_RECOVERY_REQUIRED',confirmedFloor:'1'}});
 void f.c.startNewGame();assert.deepEqual(f.calls,[]);
});
test('N20 incompatible freeze reason does not authorize corrupt confirmation',async()=>{
 const f=await setup(),a=preview('a');
 f.publish({runState:'RECOVERING',persistence:{...frozen(a),reason:'IO_UNAVAILABLE'}});
 void f.c.confirmCorruptMarkerRecovery();assert.deepEqual(f.calls,[]);
});

