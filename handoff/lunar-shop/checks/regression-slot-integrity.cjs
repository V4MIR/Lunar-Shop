'use strict';
// From handoff/lunar-shop: node checks/regression-slot-integrity.cjs [prototype.html prototype-stocked.html prototype-unlocked.html]
// Optional QA_SAVE_REPO points at a local Git checkout with the historical HTML.
// All writes use isolated, offline Playwright contexts.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const chrome=process.env.CHROME_PATH||undefined;
const defaults=['prototype.html','prototype-stocked.html','prototype-unlocked.html'];
const files=process.argv.length>2?process.argv.slice(2):defaults;
const checks=path.resolve(process.env.QA_CHECKS||'checks');
const history=['01-key','02-fair','03-cube','04-offline'].map(name=>JSON.parse(fs.readFileSync(path.join(checks,name+'.json'),'utf8')));
const epoch=history[3].savedAt;
const button=(p,name)=>p.getByRole('button',{name,exact:typeof name==='string'}).first();
const click=(p,name)=>button(p,name).click();
const wait=p=>p.waitForFunction(()=>activeSlot&&!slotOpening,null,{polling:50,timeout:5000});
const resume=async p=>{await button(p,'Продолжить').evaluate(e=>e.click());await wait(p)};
const seed=(p,s,n=1)=>p.evaluate(({s,n})=>{
 const k=legacySaveKey+':slot:'+n;
 localStorage.setItem(k+':skip-guide','1');localStorage.setItem(k,JSON.stringify(s));refreshSlotMenu();
},{s,n});
const results=[];
function check(label,actual,expected){
 try{assert.deepEqual(actual,expected)}catch(e){results.push({label,actual,expected})}
}
async function tab(c,f,errors,fixed=true){
 const p=await c.newPage();p.setDefaultTimeout(5000);
 p.on('pageerror',e=>errors.push(String(e)));
 p.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.url()+' '+r.failure()?.errorText)});
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 if(fixed){
  await p.clock.install({time:new Date(epoch-1000)});await p.clock.pauseAt(new Date(epoch));
 }
 await p.goto(pathToFileURL(path.resolve(f)).href);await p.evaluate(()=>document.fonts.ready);
 assert.ok(await p.evaluate(()=>document.fonts.check('700 24px Lora')));
 return p;
}
async function damaged(b,f,errors){
 const c=await b.newContext({offline:true}),p=await tab(c,f,errors);
 try{
  const tests=await p.evaluate(history=>{
   const failures=[];
   for(const [index,s] of history.entries())if(!validSlotState(s))failures.push('legacy '+index);
   const current=slotSnapshot(Date.now()),k=legacySaveKey+':slot:1';
   const run=(name,mutate)=>{
    const s=structuredClone(current);mutate(s);const raw=JSON.stringify(s);
    localStorage.setItem(k,raw);
    try{
     const slot=readSlot(1);
     if(!slot.damaged||slot.saved!==null||localStorage.getItem(k)!==raw)failures.push(name);
    }catch{failures.push(name+' (exception)')}
   };
   run('missing boiling',s=>{delete s.boiling});
   run('missing end of mortar job',s=>{s.activeGrind={ingredient:'prismatic_crystal',quantity:1};delete s.grindingEnd});
   run('mortar job without deadline',s=>{s.activeGrind={ingredient:'stoneflower',quantity:2}});
   run('non-numeric replacement timer',s=>s.orderReplacementReadyAt='never');
   run('fake reputation',s=>s.completedPotionOrders=['unknown','unknown_2']);
   run('order object as id',s=>s.orders=[{id:{toString:0},quantity:1}]);
   run('order duplicate',s=>s.orders=[{id:'sun',quantity:1,items:[{id:'sun',quantity:1},{id:'sun',quantity:1}]}]);
   run('mixed duplicate',s=>s.orders=[{id:'sun',quantity:1,type:'mixed',items:[{id:'sun',quantity:1},{id:'sun',quantity:1}]}]);
   run('ordinary essence',s=>s.orders=[{id:'solar_essence',quantity:1}]);
   run('huge order',s=>s.orders=[{id:'sun',quantity:6,type:'large'}]);
   run('unknown voyage',s=>s.orders=[{id:'night',quantity:3,goal:'voyage',route:'failed'}]);
   run('extra slots',s=>s.orders=Array.from({length:5},()=>({id:'sun',quantity:1})));
   run('array as id',s=>s.finishedBrews=[{recipe:['tea'],quantity:1}]);
   run('false flag as string',s=>s.brewAutomation='false');
   run('lost cube reservation',s=>{s.upgradeLevels.distill_queue=1;s.distillQueue=[{id:'lunar_essence',quantity:1,inputs:['night','dream'],copies:{dream:0}}]});
   run('queue disabled',s=>{s.upgradeLevels.distill_queue=0;s.distillQueue=[{id:'lunar_essence',quantity:1,inputs:['night','dream'],copies:{night:1,dream:0}}]});
   run('ready essence lost',s=>{s.distillReady='lunar_essence';s.finishedDistills=[]});
   run('bad reserve for retired recipe',s=>{s.brewQueue=[{recipe:'clear_sight',quantity:1,costs:[['lunar_essence',100]]}]});
   run('invalid mirror sample',s=>{s.beds[0]={state:'ready',plant:'mirror_flower',sample:'tea'}});
   run('missing timer in garden',s=>{s.beds[0]={state:'growing',plant:'mintleaf'}});
   run('negative stock',s=>s.tea=-1);
   if(current.fairProject.delivered===0){
    run('commission before first tea',s=>s.orders=[{id:'tea',quantity:1},commissionOrder(commissions[0])]);
    run('skipped commission gates',s=>{s.orders=[];s.commissionIndex=ferryStart});
    run('commission before movement goal',s=>{
     s.orders=[{id:'tea',quantity:1},commissionOrder(commissions[2])];
     s.commissionIndex=2;s.completedOrders=12;s.legacyProgress=12;s.completedPotionOrders=['sun'];
    });
   }else{
    run('commission before helping both characters',s=>s.orders=[{id:'tea',quantity:1},commissionOrder(commissions[ferryStart])]);
   }
   run('negative commission index',s=>s.commissionIndex=-1);
   run('non-integer commission index',s=>s.commissionIndex=1.5);
   run('out-of-range commission index',s=>s.commissionIndex=commissions.length+1);
   run('commission inconsistent with fair',s=>s.commissionIndex=s.fairProject.delivered===2?0:ferryStart+1);
   run('future upgrade scale',s=>s.upgradeScale=6);
   return failures;
  },history);
  check(f+' invalid save accepted',tests,[]);
 }finally{await c.close()}
}
async function clocks(b,f,errors){
 const c=await b.newContext({offline:true}),p=await tab(c,f,errors);
 try{
  const s=structuredClone(history[3]);
  s.commissionIndex=0;
  s.orderReplacementReadyAt=epoch+60000;
  s.activeGrind={ingredient:'prismatic_crystal',quantity:1};s.grindingEnd=epoch+20000;
  s.distillBatch={id:'lunar_essence',quantity:1,end:epoch+25000};
  await seed(p,s);await resume(p);
  const state=()=>p.evaluate(()=>{syncProductionClock();return [stock,finishedBrews.length,brewQueue.length,finishedGrinds.length,finishedDistills.length,beds[0].end-Date.now(),brewEnd-Date.now(),grindingEnd-Date.now(),distillBatch?.end-Date.now(),orderReplacementReadyAt-Date.now()]});
  const start=[0,0,1,0,0,20000,15000,20000,25000,60000];
  assert.deepEqual(await state(),start);
  for(const delta of [-3600000,3600000,0]){
   await p.clock.setSystemTime(new Date(epoch+delta));check(f+' live jump '+delta,await state(),start);
  }
  await p.reload();await p.clock.setSystemTime(new Date(epoch+3600000));await resume(p);
  check(f+' menu jump',await state(),start);
  await p.clock.setSystemTime(new Date(epoch));await p.evaluate(()=>saveGame());await p.reload();await resume(p);
  check(f+' after restoring time',await state(),start);
  await p.reload();await p.clock.fastForward(2500);await p.clock.setSystemTime(new Date(epoch+7200000));await resume(p);
  check(f+' actual wait in menu',await state(),[0,0,1,0,0,17500,12500,17500,22500,57500]);
 }finally{await c.close()}
}
async function offline(b,f,errors){
 const c=await b.newContext({offline:true}),p=await tab(c,f,errors);
 try{
  const saved=structuredClone(history[3]);
  saved.upgradeScale=5;saved.upgradeLevels.grinding=1;saved.upgradeLevels.distill_queue=1;
  saved.fairProject={route:'warm',delivered:2};saved.completedOrders=30;saved.legacyProgress=36;
  saved.completedPotionOrders=['tea','sun','wind','rainbow'];
  saved.afterFair.completed=['crossing','orchard'];
  saved.commissionIndex=await p.evaluate(()=>commissions.length);
  saved.groundStock.rainbow_powder=0;saved.potionStock={night:3,dream:2,lunar_essence:0};
  saved.mirrorStock={night:1,dream:0};saved.beds[1]={state:'empty'};
  saved.activeGrind={ingredient:'prismatic_crystal',quantity:2};saved.grindingEnd=epoch+20000;
  saved.grindQueue=[{ingredient:'prismatic_crystal',quantity:1,costs:[['prismatic_crystal',1]]}];
  saved.distillBatch={id:'lunar_essence',quantity:2,end:epoch+25000};
  saved.distillQueue=[{id:'lunar_essence',quantity:3,inputs:['night','dream'],copies:{night:1,dream:2}}];
  const state=()=>p.evaluate(()=>[stock,tea,groundStock.rainbow_powder,potionCount('lunar_essence'),finishedBrews.length,finishedGrinds.length,finishedDistills.length,brewQueue.length,grindQueue.length,distillQueue.length,
    boiling?brewEnd-Date.now():0,grindingEnd?grindingEnd-Date.now():0,distillBatch?distillBatch.end-Date.now():0,potionCount('night'),potionCount('dream'),mirrorCount('night'),mirrorCount('dream')]);
  await seed(p,saved);await p.clock.fastForward(25000);await resume(p);
  const partial=[3,0,0,0,1,1,2,0,0,0,5000,15000,25000,3,2,1,0];
  check(f+' offline parallel queues',await state(),partial);
  await p.reload();await resume(p);
  check(f+' no duplicate after reenter',await state(),partial);
  await p.clock.fastForward(25000);await p.evaluate(()=>saveGame());
  check(f+' ready batches',await state(),[6,0,0,0,2,2,5,0,0,0,0,0,0,3,2,1,0]);
  await p.evaluate(()=>{collectBrews();collectGroundIngredients();collectDistillation();return saveGame()});
  await p.reload();await resume(p);
  check(f+' collect no duplication',await state(),[6,2,3,5,0,0,0,0,0,0,0,0,0,3,2,1,0]);
  await p.reload();
  const start=await p.evaluate(()=>Date.now());
  saved.savedAt=start;saved.beds[0].duration=7200000;saved.beds[0].end=start+7200000;
  saved.brewEnd=start+15000;saved.grindingEnd=start+20000;saved.distillBatch.end=start+25000;
  Object.assign(saved.upgradeLevels,{brew_collect:1,grind_collect:1,distill_collect:1});
  await seed(p,saved);await p.clock.fastForward(9*3600000);await resume(p);
  check(f+' 9h absent, credited 2h',await state(),[3,2,3,5,0,0,0,0,0,0,0,0,0,3,2,1,0]);
  assert.equal(await p.evaluate(()=>beds[0].end-Date.now()),20000);
  await p.reload();await resume(p);assert.equal(await p.evaluate(()=>beds[0].end-Date.now()),20000);
  check(f+' cap no duplication',await state(),[3,2,3,5,0,0,0,0,0,0,0,0,0,3,2,1,0]);
  await p.reload();
  saved.savedAt=await p.evaluate(()=>Date.now());saved.beds[0]={state:'empty'};
  saved.brewEnd=saved.savedAt+15000;saved.grindingEnd=saved.savedAt+20000;saved.distillBatch.end=saved.savedAt+25000;
  saved.brewAutomation=false;saved.grindAutomation=false;saved.distillAutomation=false;
  await seed(p,saved);await p.clock.fastForward(90000);await resume(p);
  check(f+' queue paused',await state(),[0,1,2,2,0,0,0,1,1,1,0,0,0,3,2,1,0]);
  await p.reload();await resume(p);
  await p.evaluate(()=>{refundDistillation(distillQueue.shift());saveGame()});
  await p.reload();await resume(p);
  check(f+' originals and copies refund',await state(),[0,1,2,2,0,0,0,1,1,0,0,0,0,5,3,2,2]);
 }finally{await c.close()}
}
async function historical(b,f,i,errors){
 const oldName=defaults[i];
 for(const rev of ['f7261c8','53d5790','6ec0a3e']){
  const old=require('node:child_process').execFileSync('git',['-C',process.env.QA_SAVE_REPO,'show',rev+':handoff/lunar-shop/'+oldName],{encoding:'utf8'});
  const c=await b.newContext({offline:true}),p=await tab(c,f,errors);
  try{
   // Use a clean file-origin document and the archived inline game. Original media are local.
   await p.goto(pathToFileURL(path.join(checks,'04-offline.json')).href);
   const base=pathToFileURL(path.resolve(f)).href;
   await p.setContent('<base href="'+base+'">'+old.replace(/<script src=[^>]+><\/script>/g,''));
   await button(p,'Новая игра').evaluate(e=>e.click());await button(p,/^Слот 1/).evaluate(e=>e.click());
   await p.waitForFunction(()=>!!activeSlot,null,{polling:50});
   const oldState=await p.evaluate(()=>{
    stock+=9;coins+=54;upgradeLevels.queue=1;scheduleBrew('tea',1);scheduleBrew('tea',1);
    ensureOrders();saveGame();return JSON.parse(localStorage.getItem(activeSlot.key));
   });
   assert.equal(oldState.brewQueue.length,1);
   await p.goto(base);
   await p.evaluate(s=>{
    localStorage.removeItem(legacySaveKey+':slot:1');localStorage.setItem(legacySaveKey,JSON.stringify(s));refreshSlotMenu();
   },oldState);
   await resume(p);
   check(f+' historical '+rev,await p.evaluate(()=>[coins,stock,boiling,brewQueue.length,completedOrders,validSlotState(readSlot(1).saved)]),
     [oldState.coins,oldState.stock,true,1,oldState.completedOrders,true]);
   await p.clock.fastForward(32000);await p.reload();await resume(p);
   check(f+' historical production '+rev,await p.evaluate(()=>tea+finishedBrews.reduce((n,x)=>n+x.quantity,0)),oldState.tea+2);
  }finally{await c.close()}
 }
}
async function earlyGame(b,f,i,errors){
 const c=await b.newContext({offline:true,viewport:{width:1280,height:720}}),p=await tab(c,f,errors,false);
 try{
  await click(p,'Новая игра');await click(p,/^Слот 1/);await wait(p);
  if(i===0){await click(p,'Начать');await click(p,'Пропустить обучение')}
  const startIndex=i===2?await p.evaluate(()=>ferryStart):0;
  assert.deepEqual(await p.evaluate(()=>[commissionIndex,readSlot(1).saved.commissionIndex]),[startIndex,startIndex]);
  if(i!==2){
   // Only the tea stock is a fixture. All four deliveries and reloads go through the UI.
   await p.evaluate(()=>{tea=4;saveGame()});
   for(const [j,n] of [1,2,1,3].entries()){
    await click(p,'Открыть ЗАКАЗЫ');await click(p,'Выполнить');
    const before=await p.evaluate(()=>[completedOrders,orders.length,tea,coins,reputation(),fairProject.delivered]);
    assert.deepEqual(before,[j+1,n,3-j,(i?999:15)+[15,30,39,48][j],j+1,0]);
    await p.reload();await resume(p);
    check(f+' tea checkpoint '+(j+1),await p.evaluate(()=>[completedOrders,orders.length,tea,coins,reputation(),fairProject.delivered]),before);
   }
  }
  await p.reload();
  // The legacy slot format predates the cube, story flags and nested queue reservations.
  const old=structuredClone(history[0]);
  for(const key of ['distillBatch','distillReady','afterFair','fairProject','groundStock'])delete old[key];
  await seed(p,old,2);await click(p,'Загрузить');await click(p,/^Слот 2/);await wait(p);
  assert.deepEqual(await p.evaluate(()=>[coins,completedOrders,!!distillBatch,distillQueue.length,!!distillReady]),[100,5,false,0,false]);
  await p.reload();await resume(p);
  assert.deepEqual(await p.evaluate(()=>[activeSlot.number,coins,completedOrders]),[2,100,5]);
 }finally{await c.close()}
}
async function realSlots(b,f,i,errors){
 const c=await b.newContext({offline:true,viewport:{width:i===1?1920:1280,height:i===1?1080:720}});
 const a=await tab(c,f,errors,false),p=await tab(c,f,errors,false);
 try{
  await click(a,'Новая игра');await click(a,/^Слот 3/);await wait(a);
  assert.deepEqual(await a.evaluate(()=>[activeSlot.number,coins,stock]),[3,i?999:15,i?99:0]);
  await click(p,'Продолжить');await p.waitForFunction(()=>!slotOpening&&document.body.innerText.includes('уже открыт'));
  await click(p,'Новая игра');await click(p,/^Слот 3/);await click(p,'Отмена');
  await click(p,/^Слот 2/);await wait(p);assert.equal(await p.evaluate(()=>activeSlot.number),2);
  await p.reload();await click(p,'Продолжить');await wait(p);assert.equal(await p.evaluate(()=>activeSlot.number),2);
  await p.evaluate(()=>{const key=legacySaveKey+':slot:3',s=JSON.parse(localStorage.getItem(key));s.coins+=23;localStorage.setItem(key,JSON.stringify(s))});
  await a.waitForFunction(()=>!activeSlot&&startScreen==='slot-error');
  assert.equal(await a.evaluate(()=>readSlot(3).saved.coins),i?1022:38);
 }finally{await c.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:chrome,headless:true});
 try{
  for(const f of files){
   const i=/unlocked|всё открыто/i.test(f)?2:/stocked|нулевой прогресс/i.test(f)?1:0;
   const errors=[];
   for(const script of fs.readFileSync(f,'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(script[1]);
   await realSlots(b,f,i,errors);
   await earlyGame(b,f,i,errors);await damaged(b,f,errors);await clocks(b,f,errors);await offline(b,f,errors);
   if(process.env.QA_SAVE_REPO)await historical(b,f,i,errors);
   check(f+' errors',errors,[]);
   console.log('Finished',f);
  }
 }finally{await b.close()}
 if(results.length){console.error(JSON.stringify(results,null,2));process.exitCode=1}
 else console.log('PASS save integrity, timing and concurrent slots');
})().catch(err=>{console.error(err);process.exitCode=1});
