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
 await delay(250);
 const geom=async(id,safe)=>{const boxes=await run("return Object.fromEntries(buttons().map(n=>[n,box(n.replace('BtnFormal',''))]))");check(id,Object.values(boxes).every(b=>b.a.x>=safe[0]-.5&&b.a.y>=safe[1]-.5&&b.z.x<=safe[2]+.5&&b.z.y<=safe[3]+.5),{safe,boxes});await shot(id);};
 await geom('XW01-portrait',[0,47,390,810]);
 await run("pubPreview('a')");
 await delay(70);
 const target=(await run("return box('ConfirmCorrupt')")).center;
 const requests=()=>run("return f.calls.filter(c=>c.method==='recoverSave')");
 await pointer('mousePressed',target);await run("pubPreview('b');pubPreview('a');");await pointer('mouseReleased',target);await delay(50);
 check('XW02 A-B-A requires new gesture',(await requests()).length===0,await requests());
 await pointer('mousePressed',target);
 await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1,buttons:1});
 await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',...target,buttons:1});
 await pointer('mouseReleased',target);await delay(75);
 check('XW03 leave and reenter without new press cancels',(await requests()).length===0,await requests());
 const settle=async()=>{await run("for(const p of f.pending)p.resolve({outcome:'FAILED',reason:'IO_UNAVAILABLE'});");await delay(40);};
 await settle();
 const touch=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 let n=(await requests()).length;
 await touch('touchStart',[target]);await touch('touchCancel',[]);await delay(100);
 check('XW04 touch cancel',(await requests()).length===n,await requests());
 await touch('touchStart',[target]);await touch('touchEnd',[]);await delay(120);
 let reqs=await requests();const cred=await run("return mk('a').confirmation");
 check('XW05 fresh touch yields one exact confirmation',reqs.length===n+1&&JSON.stringify(reqs.at(-1).arg.confirmation)===JSON.stringify(cred),reqs);
 await settle();await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
 await run("f.publish({runState:'RECOVERING',persistence:{status:'FROZEN',reason:'IO_UNAVAILABLE',confirmedFloor:'1'}})");
 n=(await requests()).length;await click('RecoverStandard');reqs=await requests();
 check('XW06 standard click',reqs.length===n+1&&reqs.at(-1).arg.mode==='STANDARD',reqs);
 await settle();await run("f.publish({runState:'RUNNING',persistence:f.ready})");
 await click('Reports');await click('Back');check('XW07 real back',(await run("return shell.router.getCurrentId()"))==='home',await run("return shell.router.getStack()"));
 await size(320,568);await delay(350);await run("view.applyViewport({visibleWidth:320,visibleHeight:568},{left:70,top:35,bottom:20})");await delay(100);await geom('XW08-narrow',[70,35,320,548]);
 await size(844,390);await delay(450);
 check('XW09 auto orientation',(await run("return view.getSnapshot().layout.orientation"))==='LANDSCAPE',await run("return view.getSnapshot().layout"));
 await run("view.applyViewport({visibleWidth:844,visibleHeight:390},{left:44,right:44,bottom:21})");await delay(100);await geom('XW10-landscape',[44,0,800,369]);
 const life=await run("for(const state of ['hidden','hidden','visible','hidden','visible']){Object.defineProperty(document,'visibilityState',{configurable:true,value:state});document.dispatchEvent(new Event('visibilitychange'));}delete document.visibilityState;return f.calls.filter(c=>['onHide','onShow'].includes(c.method)).map(c=>c.method)");
 check('XW11 lifecycle rapid and duplicate',life.join()==='onHide,onShow,onHide,onShow',life);
 await click('StartFishing');const des=await run("view.node.destroy();const old=view.getSnapshot().statusText;f.pending.at(-1).resolve({ok:false,error:{code:'BUSY',retryable:true}});f.publish({runState:'BACKGROUND'});window.dispatchEvent(new Event('resize'));return {old,errors:shell.controller.getListenerErrorCount()};");
 await delay(150);const end=await run("return {text:view.getSnapshot().statusText,destroyed:view.getSnapshot().destroyed,errors:shell.controller.getListenerErrorCount()}");
 check('XW12 destroy with pending reply publish and resize',end.destroyed&&end.errors===des.errors&&end.text===des.old,{des,end});
} catch(e){check('HARNESS',false,String(e.stack));}
finally{
 cdp?.close();chrome.kill();server.close();await delay(300);
 if(path.dirname(profile)===os.tmpdir()&&path.basename(profile).startsWith('fe001-review-ui-')){try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:150});}catch{}}
}
fs.writeFileSync(path.join(dir,'delta-chrome.json'),JSON.stringify(checks,null,2)+'\n');
process.exitCode=checks.some(c=>c.status==='FAIL')?1:0;

