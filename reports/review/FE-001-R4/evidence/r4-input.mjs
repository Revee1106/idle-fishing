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
 await run("pubPreview('a');globalThis.domTrace=[];for(const k of ['touchstart','touchmove','touchend','mousedown','mouseup'])document.addEventListener(k,ev=>domTrace.push([k,ev.sourceCapabilities?.firesTouchEvents??null]),true)");await delay(180);
 const pt=(await run("return box('ConfirmCorrupt')")).center;
 const count=()=>run("return f.calls.filter(x=>x.method==='recoverSave').length");
 const settle=async()=>{await run("for(const p of f.pending)p.resolve({outcome:'FAILED',reason:'IO_UNAVAILABLE'});");await delay(80)};
 const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 console.log('Browser',await cdp.send('Browser.getVersion'));
 await run(`globalThis.r4Events=[];globalThis.r4Mode='native';
 for(const k of ['pointerdown','touchstart','touchend','touchcancel','mousedown','mouseup']){
 window.addEventListener(k,event=>{
   const pointer=event.pointerType??null, cap=event.sourceCapabilities?.firesTouchEvents??null;
   if(k==='pointerdown'&&['capsOnly','neither'].includes(r4Mode))Object.defineProperty(event,'pointerType',{value:undefined});
   if(['mousedown','mouseup'].includes(k)&&['pointerOnly','neither'].includes(r4Mode))Object.defineProperty(event,'sourceCapabilities',{value:undefined});
   r4Events.push([k,pointer,cap,event.isTrusted]);
 },true);}
 const target=btn('ConfirmCorrupt').node;
 target.on('click',()=>r4Events.push(['node.click',f.calls.length]));
 target.on(cc.Node.EventType.MOUSE_UP,()=>r4Events.push(['node.mouseup',f.calls.length]));
 `);
 const toggle=enabled=>cdp.send('Emulation.setTouchEmulationEnabled',enabled?{enabled,maxTouchPoints:1}:{enabled});
 for(const mode of ['native','capsOnly','pointerOnly','neither']){
   await run('globalThis.r4Mode='+JSON.stringify(mode)+';r4Events.length=0');
   const base=await count();await toggle(true);
   await touch('touchStart',[pt]);await run("pubPreview('b');pubPreview('a');");await touch('touchEnd',[]);await delay(200);
   const stale=await count(),compat=await run('return r4Events.splice(0)');
   await toggle(false);await click('ConfirmCorrupt');const fresh=await count();const ordered=await run('return r4Events.splice(0)');await settle();
   const mu=ordered.findIndex(x=>x[0]==='mouseup'),clickAt=ordered.findIndex(x=>x[0]==='node.click');
   check(mode+' stationary invalidation and following independent mouse',
     stale===base&&fresh===base+1&&compat.some(x=>x[0]==='mousedown'&&x[2]===true&&x[3])&&mu>=0&&clickAt>mu,
     {base,stale,fresh,compat,ordered});
   await toggle(true);await touch('touchStart',[pt]);await touch('touchCancel',[]);await delay(120);
   const cancelled=await count(),cancelTrace=await run('return r4Events.splice(0)');
   await toggle(false);await click('ConfirmCorrupt');const m1=await count();await settle();
   await click('ConfirmCorrupt');const m2=await count();await settle();
   const fallback=mode==='neither'&&!cancelTrace.some(x=>x[0]==='mousedown');
   check(mode+' touchCancel then two independent clicks',cancelled===fresh&&m1===fresh+(fallback?0:1)&&m2===m1+1,
     {fresh,cancelled,m1,m2,cancelTrace});
 }
} catch(e){check('HARNESS',false,String(e.stack));}
finally{
 cdp?.close();chrome.kill();server.close();await delay(300);
 if(path.dirname(profile)===os.tmpdir()&&path.basename(profile).startsWith('fe001-review-ui-')){try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:150});}catch{}}
}
fs.writeFileSync(path.join(dir,'r4-input.json'),JSON.stringify(checks,null,2)+'\n');
process.exitCode=checks.some(c=>c.status==='FAIL')?1:0;

