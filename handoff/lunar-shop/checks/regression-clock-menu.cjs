'use strict';
// Run from handoff/lunar-shop. QA_SAVE_FILES may select patched working copies.
// Optional QA_SAVE_HISTORY=1 also bootstraps unmodified old builds from local Git.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const files=(process.env.QA_SAVE_FILES||'prototype.html,prototype-stocked.html,prototype-unlocked.html').split(',');
const base=f=>'lunar-shop:'+(f.includes('stocked')?'stocked':f.includes('unlocked')?'unlocked':'standard')+':v1';
const fixture=JSON.parse(fs.readFileSync('checks/04-offline.json','utf8')),epoch=fixture.savedAt;
const goto=(p,f)=>p.goto(pathToFileURL(path.resolve(f)).href);
const btn=(p,name)=>p.getByRole('button',{name,exact:typeof name==='string'}).first();
const click=(p,name)=>btn(p,name).click();
const wait=(p,f,arg)=>p.waitForFunction(f,arg,{timeout:6000,polling:50});
const current=p=>p.evaluate(()=>activeSlot?.number||0);
const write=(p,f,i,s)=>p.evaluate(({k,s})=>{if(s)localStorage.setItem(k,JSON.stringify(s));else localStorage.removeItem(k)}, {k:base(f)+':slot:'+i,s});
const orders=(n,t=0)=>({...fixture,commissionIndex:0,completedOrders:n,savedAt:epoch+t});
async function menu(b,f){
 const c=await b.newContext(),p=await c.newPage(),q=await c.newPage();
 try{
  await goto(p,f);await goto(q,f);await click(p,'Загрузить');
  assert.equal(await btn(p,/^Слот 2/).isDisabled(),true);
  // Same-document storage changes produce no storage event; activation alone repairs the view.
  await p.evaluate(({key,s})=>{localStorage.setItem(key,JSON.stringify(s));window.dispatchEvent(new Event('focus'))},{key:base(f)+':slot:3',s:orders(3)});
  assert.equal(await btn(p,/^Слот 3/).isDisabled(),false);
  await p.evaluate(key=>{localStorage.removeItem(key);document.dispatchEvent(new Event('visibilitychange'))},base(f)+':slot:3');
  assert.equal(await btn(p,/^Слот 3/).isDisabled(),true);
  await write(q,f,2,orders(4));await wait(p,()=>!document.querySelectorAll('.save-slot')[1].disabled);
  assert.match(await btn(p,/^Слот 2/).innerText(),/выполнено: 4/);
  await click(p,'Удалить сохранение из слота 2');
  const dialog=p.getByRole('dialog');await dialog.waitFor();
  await write(q,f,2,orders(6,2000));
  await p.evaluate(()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'))});
  assert.equal(await dialog.count(),1);
  await click(p,'Удалить');await wait(p,()=>document.body.innerText.includes('Удаление отменено'));
  assert.equal(await p.evaluate(()=>readSlot(2).saved.completedOrders),6);
  await click(p,'Назад');await click(p,'Новая игра');await click(p,/^Слот 2/);
  await write(q,f,2,orders(7,3000));await click(p,'Начать заново');
  await wait(p,()=>document.body.innerText.includes('Перезапись отменена'));
  assert.equal(await p.evaluate(()=>readSlot(2).saved.completedOrders),7);
  await click(p,/^Слот 2/);await write(q,f,2,null);await click(p,'Отмена');
  await wait(p,()=>document.querySelectorAll('.save-slot')[1].textContent.includes('Пустой слот'));
  await click(p,'Назад');assert.equal(await btn(p,'Продолжить').count(),0);
  await write(q,f,1,orders(1));await btn(p,'Продолжить').waitFor();
  // Same-task insert bypasses storage delivery: the callback itself must reread the latest slot.
  await p.evaluate(({key,s})=>{localStorage.setItem(key,JSON.stringify(s));[...document.querySelectorAll('button')].find(x=>x.textContent==='Продолжить').click()}, {key:base(f)+':slot:3',s:orders(9,5000)});
  await wait(p,()=>activeSlot?.number===3);
  assert.equal(await p.evaluate(()=>completedOrders),9);
  const expected=f.includes('unlocked')?await p.evaluate(()=>ferryStart):0;
  assert.deepEqual(await p.evaluate(()=>[commissionIndex,readSlot(3).saved.commissionIndex]),[expected,expected]);
 }finally{await c.close()}
}
async function locks(b,f,kind){
 const c=await b.newContext(),a=await c.newPage(),p=await c.newPage();
 try{
  await goto(a,f);await write(a,f,1,orders(2));await a.reload();await click(a,'Продолжить');await wait(a,()=>!!activeSlot);
  await p.addInitScript(k=>Object.defineProperty(navigator,'locks', {value:k==='missing'?undefined:{request:()=>k==='throw'?(()=>{throw Error('disabled')})():Promise.reject(Error('denied'))},configurable:true}),kind);
  await goto(p,f);await click(p,'Продолжить');
  await wait(p,()=>!slotOpening&&document.body.innerText.includes('Web Locks'));
  assert.equal(await current(p),0);
  await click(p,'Новая игра');await click(p,/^Слот 1/);await click(p,'Начать заново');
  await wait(p,()=>!slotOpening&&!document.querySelector('.cover')&&document.body.innerText.includes('Web Locks'));assert.equal(await current(p),0);
  await click(p,/^Слот 2/);await wait(p,()=>!slotOpening&&document.body.innerText.includes('Web Locks'));
  assert.equal(await p.evaluate(()=>readSlot(2).raw),null);
  await click(p,'Назад');await click(p,'Загрузить');await click(p,'Удалить сохранение из слота 1');await click(p,'Удалить');
  await wait(p,()=>!slotOpening&&document.body.innerText.includes('Web Locks'));assert.equal(await p.evaluate(()=>readSlot(1).saved.completedOrders),2);
  assert.equal(await current(a),1);
 }finally{await c.close()}
}
async function timer(b,f){
 const c=await b.newContext(),p=await c.newPage();
 try{
  const time=new Date(epoch+86400000);
  await p.clock.install({time});await p.clock.pauseAt(new Date(+time+1000));
  await goto(p,f);
  const t=await p.evaluate(()=>Date.now());
  let s=structuredClone(fixture);const offset=t-epoch;
  s.commissionIndex=0;
  s.savedAt=t;s.orderReplacementReadyAt=t+50000;s.brewEnd+=offset;s.activeGrind={ingredient:'prismatic_crystal',quantity:1};s.grindingEnd=t+8000;s.distillBatch={id:'lunar_essence',quantity:1,end:t+9000};
  s.beds.filter(x=>x.state==='growing').forEach(x=>x.end+=offset);
  await write(p,f,1,s);await p.reload();
  await p.getByRole('button',{name:'Продолжить',exact:true}).evaluate(e=>e.click());await wait(p,()=>!!activeSlot);
  const snapshot=()=>p.evaluate(()=>{syncProductionClock();return [stock,tea,finishedBrews.length,brewQueue.length,...beds.slice(0,2).map(b=>b.end-Date.now()),brewEnd-Date.now(),grindingEnd-Date.now(),distillBatch?distillBatch.end-Date.now():0,orderReplacementReadyAt-Date.now()]});
  const initial=await snapshot();
  assert.deepEqual(initial,[0,0,0,1,20000,5000,15000,8000,9000,50000]);
  for(const time of [t+3600000,t-86400000,t+123456,t]){
   await p.clock.setSystemTime(new Date(time));assert.deepEqual(await snapshot(),initial);
   assert.equal(await p.evaluate(()=>saveGame()),true);
  }
  await p.clock.runFor(2000);await p.clock.setSystemTime(new Date(t+3600000));
  assert.deepEqual(await snapshot(),[0,0,0,1,18000,3000,13000,6000,7000,48000]);
  await p.reload();await p.getByRole('button',{name:'Продолжить',exact:true}).evaluate(e=>e.click());await wait(p,()=>!!activeSlot);
  assert.deepEqual(await snapshot(),[0,0,0,1,18000,3000,13000,6000,7000,48000]);
  await p.clock.fastForward(3600000);await p.evaluate(()=>syncProductionClock());
  const actual=()=>p.evaluate(()=>[stock,finishedBrews.reduce((a,x)=>a+x.quantity,0),brewQueue.length,...beds.slice(0,2).map(b=>b.state),orderReplacementReadyAt<=Date.now()]);
  assert.deepEqual(await actual(),[15,2,0,'ready','ready',true]);
  // Once settled, another clock correction cannot duplicate output.
  await p.clock.setSystemTime(new Date(t));await snapshot();assert.deepEqual(await actual(),[15,2,0,'ready','ready',true]);
  // A valid boundary-length job must finish and replant exactly once, not run through nine hours.
  await p.evaluate(()=>{stock=0;beds[1]={state:'empty'};beds[0]={state:'growing',plant:'mintleaf',duration:offlineLimit,end:Date.now()+offlineLimit}});
  await p.clock.fastForward(9*3600000);await p.evaluate(()=>syncProductionClock());
  assert.deepEqual(await p.evaluate(()=>[!!activeSlot,stock,beds[0].state,beds[0].end-Date.now()]),[true,3,'growing',20000]);
  // A lifecycle-confirmed freeze also works on OSes that pause the monotonic clock.
  await p.evaluate(()=>document.dispatchEvent(new Event('freeze')));
  const now=await p.evaluate(()=>Date.now());
  await p.clock.setSystemTime(new Date(now+10000));
  await p.evaluate(()=>document.dispatchEvent(new Event('resume')));
  assert.deepEqual(await p.evaluate(()=>[!!activeSlot,stock,beds[0].end-Date.now()]),[true,3,10000]);
 }finally{await c.close()}
}
async function historical(b){
 const {execFileSync}=require('node:child_process'),http=require('node:http');
 const revisions=['f7261c8','53d5790'];
 const blobs=new Map();
 for(const rev of revisions)for(const fname of ['prototype.html','prototype-stocked.html','prototype-unlocked.html','tutorial.js','music.js','sound.js','discovery.js']){
  try{blobs.set('/'+rev+'/'+fname,execFileSync('git',['show',rev+':handoff/lunar-shop/'+fname],{encoding:'utf8',stdio:['ignore','pipe','ignore'],maxBuffer:8e6}))}catch(e){if(fname.endsWith('html'))throw e}
 }
 const srv=http.createServer((req,res)=>{const u=(req.url||'').split('?')[0];if(!blobs.has(u)){res.writeHead(204);res.end();return}res.setHeader('content-type',u.endsWith('.html')?'text/html; charset=utf-8':'application/javascript; charset=utf-8');res.end(blobs.get(u))});
 await new Promise((ok,err)=>{srv.once('error',err);srv.listen(0,'127.0.0.1',ok)});
 try{for(const rev of revisions)for(const f of files){
  const c=await b.newContext(),p=await c.newPage();
  try{
   const variant=f.includes('stocked')?'prototype-stocked.html':f.includes('unlocked')?'prototype-unlocked.html':'prototype.html';
   await p.goto('http://127.0.0.1:'+srv.address().port+'/'+rev+'/'+variant);
   await click(p,'Новая игра');await click(p,/^Слот 1/);await wait(p,()=>!!activeSlot);
   const old=await p.evaluate(()=>{coins+=37;saveGame();return JSON.parse(localStorage.getItem(activeSlot.key))});
   await goto(p,f);
   // Legacy base (unnumbered) key must also be adopted into slot 1 without a reset.
   await p.evaluate(({key,old})=>localStorage.setItem(key,JSON.stringify(old)),{key:base(f),old});await p.reload();
   await click(p,'Продолжить');await wait(p,()=>activeSlot?.number===1);
   assert.equal(await p.evaluate(()=>coins),old.coins);
   assert.equal(await p.evaluate(()=>validSlotState(JSON.parse(localStorage.getItem(activeSlot.key)))),true);
   console.log('PASS real historical build '+rev+' '+variant);
  }finally{await c.close()}
 }}finally{await new Promise(r=>srv.close(r))}
}
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  for(const f of files){await menu(b,f);console.log('PASS live menus + stale confirms '+f);for(const kind of ['missing','reject','throw'])await locks(b,f,kind);console.log('PASS missing/rejected/broken lock service '+f);await timer(b,f);console.log('PASS forward/backward clock, reload, freeze + capped sleep '+f)}
  if(process.env.QA_SAVE_HISTORY==='1')await historical(b);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
