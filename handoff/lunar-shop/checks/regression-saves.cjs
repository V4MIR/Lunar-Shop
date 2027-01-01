'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const files=process.env.QA_SAVE_FILES?process.env.QA_SAVE_FILES.split(','):['prototype.html','prototype-stocked.html','prototype-unlocked.html'];
const keyFor=f=>f.includes('stocked')?'lunar-shop:stocked:v1:slot:1':f.includes('unlocked')?'lunar-shop:unlocked:v1:slot:1':'lunar-shop:standard:v1:slot:1';
const fixture=JSON.parse(fs.readFileSync(path.resolve('checks/04-offline.json'),'utf8'));
const button=(p,name)=>p.getByRole('button',{name,exact:typeof name==='string'}).first();
const click=(p,name)=>button(p,name).click();
const entered=p=>p.waitForFunction(()=>activeSlot!==null);
const open=async(p,f)=>{await p.goto(pathToFileURL(path.resolve(f)).href);p.setDefaultTimeout(4500)};
async function newSlot(p,number=1){await click(p,'Новая игра');await click(p,new RegExp('^Слот '+number));await entered(p)}
async function resume(p){await click(p,'Продолжить');await entered(p)}
async function initFixture(p,f,snapshot){
 await open(p,f);
 await p.evaluate(({key,snapshot})=>localStorage.setItem(key,JSON.stringify(snapshot)),{key:keyFor(f),snapshot});
 await p.reload();
}
async function checkCommissionMigration(browser,file){
 const context=await browser.newContext({offline:true});
 try{
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  await page.clock.install({time:new Date(fixture.savedAt)});
  await open(page,file);
  const [fair,all]=await page.evaluate(()=>[ferryStart,commissions.length]);
  // The archived key snapshot earned 11 points, clearing the 8 and 10 gates.
  for(const [name,index] of [['01-key',2],['02-fair',fair],['03-cube',fair],['04-offline',0],['old-voyage',all]]){
   const source=name==='old-voyage'?'03-cube':name;
   const saved=JSON.parse(fs.readFileSync(path.resolve('checks',source+'.json'),'utf8'));
   assert.equal(Object.hasOwn(saved,'commissionIndex'),false,name+' must predate commissions');
   if(name==='old-voyage')saved.afterFair.completed=['crossing','orchard'];
   await initFixture(page,file,saved);
   await resume(page);
   const state=()=>page.evaluate(()=>[
    commissionIndex,JSON.parse(localStorage.getItem(activeSlot.key)).commissionIndex,
    completedOrders,coins,nightAvailable()
   ]);
   const restored=file.includes('unlocked')?Math.max(index,fair):index;
   const expected=[restored,restored,saved.completedOrders,saved.coins,name==='old-voyage'];
   assert.deepEqual(await state(),expected,name+' migrated state');
   await page.reload();await resume(page);
   assert.deepEqual(await state(),expected,name+' migration persisted');
   await page.reload();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS legacy commission migration and second load: '+file);
 }finally{await context.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
 for(const file of files){
  const c=await browser.newContext({viewport:{width:1280,height:720}});
  const p=await c.newPage(),q=await c.newPage(),errors=[];
  for(const tab of [p,q])tab.on('pageerror',e=>errors.push(String(e)));
  await open(p,file);await newSlot(p);
  await open(q,file);await click(q,'Продолжить');
  await q.waitForFunction(()=>!slotOpening&&document.body.innerText.includes('уже открыт'));
  assert.equal(await q.evaluate(()=>activeSlot),null);
  assert.equal(await p.evaluate(()=>activeSlot.number),1);
  // A competing new game may show a confirmation, but cannot overwrite the owned slot.
  await click(q,'Новая игра');await click(q,/^Слот 1/);await click(q,'Начать заново');
  await q.waitForFunction(()=>!slotOpening&&document.body.innerText.includes('уже открыт'));
  await click(q,'Назад');await click(q,'Загрузить');await click(q,'Удалить сохранение из слота 1');await click(q,'Удалить');
  await q.waitForFunction(()=>!slotOpening&&document.body.innerText.includes('открыт в другой вкладке'));
  assert.equal(await p.evaluate(()=>activeSlot.number),1);
  assert.equal(await q.evaluate(key=>JSON.parse(localStorage.getItem(key)).coins,keyFor(file)),file.includes('stocked')||file.includes('unlocked')?999:15);
  // A different slot can be played concurrently.
  await click(q,'Назад');await newSlot(q,2);
  assert.equal(await q.evaluate(()=>activeSlot.number),2);
  await q.close();
  // Close the owner and load the released slot from a fresh page.
  await p.close();const r=await c.newPage();await open(r,file);
  await click(r,'Загрузить');await click(r,/^Слот 1/);await entered(r);
  assert.equal(await r.evaluate(()=>activeSlot.number),1);
  assert.deepEqual(errors,[]);
  await c.close();
  console.log('PASS exclusive slot lock, overwrite, deletion, different slot, release: '+file);
 }
 const f=files.find(x=>!x.includes('stocked')&&!x.includes('unlocked'))||files[0];
 for(const scenario of ['sleep','rollback','damaged']){
  const c=await browser.newContext({viewport:{width:1280,height:720}}),p=await c.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  const sample=JSON.parse(JSON.stringify(fixture));
  sample.commissionIndex=0;
  if(scenario==='damaged')delete sample.activeBrewQuantity;
  await p.clock.install({time:new Date(sample.savedAt)});
  await initFixture(p,f,sample);
  if(scenario==='damaged'){
   assert.equal(await p.evaluate(()=>readSlot(1).damaged),true);
   assert.equal(await p.evaluate(key=>Object.hasOwn(JSON.parse(localStorage.getItem(key)),'activeBrewQuantity'),keyFor(f)),false);
  }else{
   await resume(p);
   if(scenario==='sleep'){
    await p.clock.fastForward(2*60*60*1000);
    assert.deepEqual(await p.evaluate(()=>[stock,tea,finishedBrews.reduce((n,x)=>n+x.quantity,0),brewQueue.length,...beds.slice(0,2).map(b=>b.state)]),[15,0,2,0,'ready','ready']);
   }else{
    const before=await p.evaluate(()=>beds[0].end-Date.now());
    await p.clock.setSystemTime(new Date(sample.savedAt-3600000));
    await p.clock.runFor(240);
    const after=await p.evaluate(()=>beds[0].end-Date.now());
    assert.ok(after>0&&after<=before+50&&after>before-1200,[before,after]);
    await p.reload();await resume(p);
    assert.ok(await p.evaluate(()=>beds[0].end-Date.now()<21000));
   }
  }
  assert.deepEqual(errors,[]);await c.close();console.log('PASS '+scenario);
 }
 // All historical supported snapshots remain accepted without mutating their files.
 const p=await browser.newPage();await open(p,f);
 for(const name of ['01-key','02-fair','03-cube','04-offline']){
  const saved=JSON.parse(fs.readFileSync(path.resolve('checks',name+'.json'),'utf8'));
  assert.equal(await p.evaluate(s=>validSlotState(s),saved),true,name);
 }
 await p.close();console.log('PASS historical schemas');
 for(const file of files)await checkCommissionMigration(browser,file);
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
