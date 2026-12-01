// Injected through the production factory. Read-only sample records may come from the test data provider.
// All write methods and subscriptions belong to this recorder. No backend gate rejects a request.
export function controlledApi(baseRead) {
  const ready = {status:'READY', identity:{generation:'1',epoch:'review'},revision:'1'};
  const state = {runState:'RUNNING',persistence:ready, revision:'10',nextSeq:'4'};
  const listeners = new Set();
  const calls = [], pending = [];
  function waiting(method, arg) {
    calls.push({method,arg});
    return new Promise((resolve,reject)=>pending.push({method,arg,resolve,reject}));
  }
  function publish(patch, notices) {
    Object.assign(state,patch);
    for(const listener of listeners) listener({...state,reasons:['RUN_STATE_CHANGED','PERSISTENCE_CHANGED'],notices});
  }
  const api = {
    read:{...baseRead, commandMetadata:()=>({runState:state.runState,revision:state.revision,nextSeq:state.nextSeq}),
      player:()=>({...baseRead.player(),revision:state.revision}),persistence:()=>state.persistence},
    initialize:async()=>({ok:true,data:{state:state.runState,revision:state.revision,reportIds:[]}}),
    subscribe:fn=>{listeners.add(fn); return ()=>listeners.delete(fn);},
    dispatch:arg=>waiting('dispatch',arg),recoverSave:arg=>waiting('recoverSave',arg),
    startNewGame:()=>waiting('startNewGame'),
    onHide:async()=>{calls.push({method:'onHide'});return {ok:true,data:undefined};},
    onShow:async()=>{calls.push({method:'onShow'});return {ok:true,data:undefined};},
    tick:()=>waiting('tick'),requestDelete:()=>waiting('requestDelete'),confirmDelete:arg=>waiting('confirmDelete',arg)
  };
  return {ready,state,api,calls,pending,publish,listeners,waiting};
}
export function preview(letter, revision='5') {
  const identity={generation:'1',epoch:'review-'+letter};
  const marker=letter.repeat(64), slots=(letter==='a'?'c':'d').repeat(64);
  return {canConfirmRecovery:true, domain:'idle_fishing_formal',identity,
    corruptMarkerSha256:marker,verifiedRevision:revision,slotsSnapshotSha256:slots,warning:'Review checkpoint '+letter,
    confirmation:{token:'test-token-'+letter,binding:{domain:'idle_fishing_formal',identity,
      expectedCorruptMarkerSha256:marker,expectedValidRevision:revision,expectedSlotsSnapshotSha256:slots}}};
}

