const fs=require('node:fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async()=>{
 const b=await chromium.launch({executablePath:(process.env.CHROME_PATH || undefined)});
 try{
 for(const f of fs.readdirSync('.').filter(f=>/^prototype(?:-stocked|-unlocked)?\.html$/.test(f))){
 const p=await b.newPage({viewport:{width:1280,height:720}}),errors=[];
 p.setDefaultTimeout(4500);p.on('pageerror',e=>errors.push(String(e)));
 const btn=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first(),click=name=>btn(name).click();
 await p.goto(pathToFileURL(f).href);
 await click('Новая игра');await click(/^Слот 3/);await p.waitForFunction(()=>activeSlot&&!slotOpening);
 if(f==='prototype.html'){await click('Начать');await click('Пропустить обучение')}
 for(const variant of ['box','letter','dock','entire']){
  await p.evaluate(variant=>{
   const key=activeSlot.key,s=readSlot(activeSlot.number).saved;
   s.completedOrders=30;s.legacyProgress=30;s.completedPotionOrders=['sun','wind','rainbow'];
   s.commissionIndex=commissions.length;
   s.fairProject={route:'warm',delivered:2};
   s.afterFair={route:'crossing',done:true,completed:['crossing','orchard'],practiced:variant==='box'?['crossing','orchard']:[],used:['crossing'],master:variant==='letter',legacyStage:0};
   s.potionStock.healing_draught=2;s.potionStock.legacy=1;
   s.orders=[{id:'tea',quantity:1,customer:'Травница Мира'}];
   if(variant==='dock')s.orders[1]={id:'healing_draught',quantity:1,customer:'Торговец Савва',goal:'dock'};
   else s.orders[1]={id:'sun',quantity:1,customer:'Пекарь Тихон'};
   delete s.mirrorStock;delete s.distillQuantity;
   localStorage.setItem(key,JSON.stringify(s));activeSlot=null
  },variant);
  await p.reload();await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);
  if(!(await btn('Открыть ЗАКАЗЫ').count()))console.log(f,variant,errors,await p.locator('body').innerText());
  await click('Открыть ЗАКАЗЫ');
  assert.ok(await p.evaluate(()=>commissionIndex===commissions.length&&readSlot(activeSlot.number).saved.commissionIndex===commissions.length));
  assert.ok(await p.evaluate(()=>distillCapacity()===3&&mirrorUnlocked()));
  if(variant==='box'){await click('Шкатулка');assert.equal(await btn('Выпить').count(),1);await click('Закрыть')}
  if(variant==='letter'){await click('Эпилог');await click('Закрыть')}
  if(variant==='dock'){await click('К заказу Саввы');await click('Выполнить');assert.equal(await p.evaluate(()=>potionCount('healing_draught')),1)}
  if(['dock','entire'].includes(variant))assert.equal(await btn('Ночной рейс').count(),1);
 }
 assert.deepEqual(errors,[]);console.log('PASS',f);await p.close();
 }
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exit(1)});
