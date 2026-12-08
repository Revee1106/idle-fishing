import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {controlledApi,preview} from './controlled-api.mjs';
import {findChrome,startStaticServer,CdpClient,waitForDebugEndpoint,waitUntil} from './cdp-transport.mjs';
import {spawn} from 'node:child_process';
import os from 'node:os';
const dir=path.dirname(fileURLToPath(import.meta.url));
const {server,port}=await startStaticServer(path.resolve(dir,'../../../../apps/game-client/build/web-mobile'));
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'fe001-review-ui-'));
const chrome=spawn(findChrome(),['--headless=new','--disable-gpu','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
const checks=[];let cdp;
function check(id,ok,observed){checks.push({id,status:ok?'PASS':'FAIL',observed});console.log(id,ok?'PASS':'FAIL',JSON.stringify(observed));}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
try {
 const active=path.join(profile,'DevToolsActivePort');await waitUntil(()=>fs.existsSync(active));
 const page=await waitForDebugEndpoint(Number(fs.readFileSync(active,'utf8').split('\n')[0]));
 cdp=new CdpClient(page.webSocketDebuggerUrl);await cdp.waitOpen();await cdp.send('Runtime.enable');await cdp.send('Page.enable');
 const ev=expr=>cdp.evalJson(expr);
 const size=(width,height)=>cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
 const shot=name=>cdp.screenshot(path.join(dir,name+'.png'));
 await size(390,844);await cdp.send('Page.navigate',{url:'http://127.0.0.1:'+port});
 await waitUntil(()=>ev('!!globalThis.__SPIKE_HARNESS__?.ready'));
 const boot=await ev("cc.director.getScene().getChildByName('Canvas').children.map(n=>n.name)");
 check('W01 default S0 boot',boot.includes('CodeFirstRoot')&&!boot.includes('FormalShellViewRoot'),boot);
 await shot('default-s0');
 const mounted=await ev(`(async()=>{
  const load=name=>System.import('chunks:///_virtual/'+name+'.ts');
  const {createProductionAppShell:prod}=await load('FormalAppEntry');
  const {FormalShellView:View}=await load('FormalShellView');
  const {MockApplicationApi:Data}=await load('MockApplicationApi');
  const f=(${controlledApi.toString()})(new Data().read);
  const mk=${preview.toString()};
  const shell=prod(f.api);
  const blank=prod(null);const closed={mode:blank.bindingMode,player:blank.controller.getState().player,init:(await blank.controller.initialize()).ok};
  blank.controller.destroy();blank.router.destroy();
  const canvas=cc.director.getScene().getChildByName('Canvas');
  canvas.getChildByName('CodeFirstRoot').active=false;
  const white=await new Promise((r,j)=>cc.resources.load('textures/white_pixel/spriteFrame',cc.SpriteFrame,(e,s)=>e?j(e):r(s)));
  const mount=()=>{const v=new View({whiteFrame:white,badgeFrame:null},shell.controller,shell.router,{visibleWidth:390,visibleHeight:844},{top:47,bottom:34});canvas.addChild(v.node);return v;};
  const view=mount(); await shell.controller.initialize();
  const frozen=p=>({status:'FROZEN',reason:'TX_STATE_CORRUPT',confirmedFloor:'2',backupRevision:p.verifiedRevision,corruptMarkerPreview:p});
  const pubPreview=letter=>f.publish({runState:'RECOVERING',persistence:frozen(mk(letter))});
  function buttons(){return view.node.getComponentsInChildren(cc.Button).map(b=>b.node.name);}
  const btn=name=>view.node.getComponentsInChildren(cc.Button).find(b=>b.node.name==='BtnFormal'+name);
  function point(pos) {const cam=canvas.getComponent(cc.Canvas).cameraComponent,s=cam.worldToScreen(pos),rect=document.getElementById('GameCanvas').getBoundingClientRect(),d=cc.view.getDevicePixelRatio();return {x:rect.left+s.x/d,y:rect.top+rect.height-s.y/d};}
  function box(name){const b=btn(name),node=b.node,t=node.getComponent('cc.UITransform');
    const a=point(t.convertToWorldSpaceAR(cc.v3(-t.width/2,t.height/2,0)));
    const z=point(t.convertToWorldSpaceAR(cc.v3(t.width/2,-t.height/2,0)));
    return {a,z,center:point(node.getWorldPosition()),interactable:b.interactable,label:node.getComponentInChildren(cc.Label).string};}
  globalThis.audit={f,shell,mk,view,mount,pubPreview,buttons,btn,box,canvas};
  return {mode:shell.bindingMode,closed,buttons:buttons(),route:view.getSnapshot().route};
 })()`);
 check('W02 compiled factory injection and unbound entry',mounted.mode==='PRODUCTION_REAL'&&mounted.closed.player===null&&!mounted.closed.init&&mounted.route==='home',mounted);
 const run=(body)=>ev('(()=>{const {f,shell,mk,view,mount,pubPreview,buttons,btn,box,canvas}=audit;'+body+'})()');
 const pointer=(type,point)=>cdp.send('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
 async function click(name){const {center}=await run("return box("+JSON.stringify(name)+")");await pointer('mousePressed',center);await pointer('mouseReleased',center);await delay(70);}
 await delay(300);
 await click('StartFishing');let calls=await run('return f.calls');
 check('W03 actual pointer reaches dispatch',calls.length===1&&calls[0].arg.command.type==='START_FISHING',calls);
 await run("for(const p of f.pending) p.resolve({ok:false,error:{code:'BUSY',retryable:true}});");
 await click('Reports');await click('Reports');const reports=await run('return {route:shell.router.getCurrentId(),depth:shell.router.getStack().length,subscriptions:f.listeners.size,buttons:buttons()}');
 check('W04 real Reports navigation and repeated enter',reports.route==='reports'&&reports.depth===2&&reports.subscriptions===1,reports);
 await run("pubPreview('a');");await delay(100);
 const routeA=await run('return {snapshot:view.getSnapshot(),buttons:buttons()}');
 check('W05 recovery route from Reports',routeA.snapshot.route==='recovery',routeA);
 await shot('portrait-preview-A');
 const boxA=await run("return box('ConfirmCorrupt')");
 await pointer('mousePressed',boxA.center);
 await run("pubPreview('b')");await pointer('mouseReleased',boxA.center);await delay(100);
 const drift=await run("return {requests:f.calls.filter(c=>c.method==='recoverSave'),detail:view.getSnapshot().detailText}");
 check('W06 gesture on A must not authorize B',!drift.requests.some(c=>c.arg.confirmation?.token==='test-token-b'),{before:routeA.snapshot.detailText,...drift});
 await shot('portrait-release-after-drift');
 await click('ConfirmCorrupt');const count=await run("return f.calls.filter(c=>c.method==='recoverSave').length");
 check('W07 pending gesture blocks second recovery',count<=1,{totalRecovery:count});
 await run("f.pending.find(p=>p.method==='recoverSave')?.resolve({outcome:'FAILED',reason:'CONCURRENT_RECOVERY_STATE_CHANGED',corruptMarkerPreview:mk('b')});");
 await delay(100);
 const beforeLock=await run("return {button:box('StartFishing'),cmd:shell.controller.getState().lastCommand,calls:f.calls.length}");
 await click('StartFishing');
 const afterLock=await run("return {cmd:shell.controller.getState().lastCommand,calls:f.calls.length}");
 check('W08 locked fishing button consumes no UI action',!beforeLock.button.interactable&&JSON.stringify(beforeLock.cmd)===JSON.stringify(afterLock.cmd),{beforeLock,afterLock});
 check('W09 locked action never reaches ApplicationApi',beforeLock.calls===afterLock.calls,{before:beforeLock.calls,after:afterLock.calls});
 await run("f.publish({runState:'RECOVERING',persistence:{status:'FROZEN',reason:'PENDING_RECOVERY_REQUIRED',confirmedFloor:'1'}})");
 const standard=await run("return {buttons:buttons().map(n=>box(n.replace('BtnFormal','')).label),detail:view.getSnapshot().detailText}");
 check('W10 same-page standard recovery is reachable',standard.buttons.some(n=>/recover|retry/i.test(n)&&!/corrupt/i.test(n)),standard);
 await run("f.publish({runState:'DELETED',persistence:{status:'DELETED'}})");
 const delsnap=await run('return view.getSnapshot()');check('W11 DELETED route from Reports',delsnap.route==='deleted',delsnap);
 await click('StartNewGame');await click('StartNewGame');
 const news=await run("return f.calls.filter(p=>p.method==='startNewGame').length");check('W12 double new game sends once',news===1,news);
 await run("f.pending.find(p=>p.method==='startNewGame')?.resolve({ok:false,error:{code:'BUSY',retryable:true}})");await delay(60);
 const retry=await run("return box('StartNewGame')");check('W13 DELETED retry presents available action',retry.interactable&&!retry.label.includes('LOCKED'),retry);
 await run("f.publish({runState:'INITIALIZING',persistence:{status:'INITIALIZING'}})");const init=await run('return view.getSnapshot()');
 check('W14 initializing route from Reports',init.route==='boot',init);
 await run("f.publish({runState:'RUNNING',persistence:f.ready});");
 await size(320,568);await delay(350);
 await run("view.applyViewport({visibleWidth:320,visibleHeight:568},{left:70,top:35,bottom:20});");await delay(100);
 const narrow=await run("return {start:box('StartFishing'),reports:box('Reports'),layout:view.getSnapshot().layout}");
 check('W15 narrow asymmetric safe rectangle contains entire toolbar',narrow.start.a.x>=70&&narrow.reports.z.x<=320&&narrow.start.a.y>=35,narrow);
 await shot('narrow-safe-insets');await click('Reports');
 await size(844,390);await delay(350);
 const resized=await run('return view.getSnapshot().layout');check('W16 automatic viewport resize refreshes mounted shell',resized.orientation==='LANDSCAPE',resized);
 await run("view.applyViewport({visibleWidth:844,visibleHeight:390},{left:44,right:44,bottom:21});");await delay(100);
 const landscape=await run("return {start:box('StartFishing'),reports:box('Reports'),confirm:box('ConfirmCorrupt'),layout:view.getSnapshot().layout}");
 const n0=await run('return f.calls.length');await click('StartFishing');const n1=await run('return f.calls.length');
 check('W17 explicit landscape layout accepts pointer',n1===n0+1&&landscape.start.a.x>=44&&landscape.reports.z.x<=800,{landscape,n0,n1});
 await shot('landscape-real-pointer');
 const platform=await run(`const h=__SPIKE_HARNESS__,before=h.getLifecycleLog().length;
   Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));
   Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'));delete document.visibilityState;
   return {witness:h.getLifecycleLog().slice(before).map(e=>e.event),forwarded:f.calls.filter(c=>['onHide','onShow'].includes(c.method)).map(c=>c.method)};`);
 check('W18 platform visibility events reach injected API',platform.forwarded.join()==='onHide,onShow',platform);
 const beforeDestroy=await run('return {label:view.getSnapshot().headerText,subs:f.listeners.size}');
 await run('view.node.destroy();');await delay(200);
 const afterDestroy=await run("const c=shell.controller,n=c.getListenerErrorCount(),before=view.getSnapshot().statusText;f.publish({runState:'ERROR',persistence:{status:'FROZEN',reason:'IO_UNAVAILABLE',confirmedFloor:'1'}});return {valid:cc.isValid(view.node),viewDisposed:view.getSnapshot().destroyed,before,after:view.getSnapshot().statusText,errors:c.getListenerErrorCount()-n,subs:f.listeners.size};").catch(e=>({readError:String(e)}));
 check('W19 destroying mounted node detaches its view',afterDestroy.valid===false&&afterDestroy.viewDisposed===true,{beforeDestroy,afterDestroy});
 const rebuilt=await run("view.dispose();const next=mount();shell.router.replace('home');f.publish({runState:'RUNNING',persistence:f.ready});const result={rootValid:cc.isValid(next.node),route:next.getSnapshot().route,subscriptions:f.listeners.size,currentDetails:next.getSnapshot().detailText};next.dispose();next.node.destroy();shell.router.destroy();shell.controller.destroy();return {...result,after:f.listeners.size}");
 check('W20 explicit teardown / recreate / compiled iteration',rebuilt.rootValid&&rebuilt.route==='home'&&rebuilt.subscriptions===1&&rebuilt.after===0,rebuilt);
 check('W21 READY without preview clears current reconfirm instruction',!rebuilt.currentDetails.includes('re-verify preview'),rebuilt.currentDetails);
} catch(e){check('HARNESS',false,String(e.stack));}
finally{
 cdp?.close();chrome.kill();server.close();await delay(300);
 if(path.dirname(profile)===os.tmpdir()&&path.basename(profile).startsWith('fe001-review-ui-')){try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:150});}catch{}}
}
fs.writeFileSync(path.join(dir,'chrome-review.json'),JSON.stringify(checks,null,2)+'\n');
process.exitCode=checks.some(c=>c.status==='FAIL')?1:0;

