'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{for(const file of ['prototype.html','prototype-stocked.html','prototype-unlocked.html']){
  const context=await browser.newContext({offline:true}),p=await context.newPage(),errors=[];
  p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(e.message));
  const btn=n=>p.getByRole('button',{name:n,exact:typeof n==='string'}).first();
  await p.goto(pathToFileURL(path.resolve(__dirname,'..',file)).href);
  await btn('Новая игра').click();await btn(/Слот 1/).click();await p.waitForFunction(()=>activeSlot&&!slotOpening);
  if(file==='prototype.html'){await btn('Начать').click();await btn('Пропустить обучение').click()}
  await p.evaluate(()=>{
   completedOrders=48;legacyProgress=48;
   for(const id of Object.keys(potionData)){completedPotionOrders.add(id);potionStock[id]=99}
   fairProject.delivered=2;commissionIndex=ferryStart;stock=99;tea=99;orderSelected=2;ensureOrders();page='orders';render();
  });
  const held=async(key,count)=>{for(let i=0;i<count;i++)await p.keyboard.down(key);await p.keyboard.up(key)};
  await p.keyboard.press('Tab');await btn('Выполнить').focus();
  await held('Enter',6);assert.equal(await p.evaluate(()=>completedOrders),49,'one held Enter must deliver one order');
  await p.keyboard.press('Enter');assert.equal(await p.evaluate(()=>completedOrders),50,'separate press is allowed');
  await held('Space',4);assert.equal(await p.evaluate(()=>completedOrders),51,'Space activates on release only');
  await p.evaluate(()=>{
   Object.assign(upgradeLevels,{queue:0,brew_collect:0,capacity:2,supplier:0});
   finishedBrews.length=0;finishedBrews.push({recipe:'tea',quantity:1});boiling=false;brewReady=true;
   brewingRecipe='tea';labMode='cauldron';labRecipe='tea';brewQuantity=1;stock=30;page='lab';render();
  });
  const before=await p.evaluate(()=>tea);await btn('Собрать зелье').focus();await held('Enter',5);
  assert.deepEqual(await p.evaluate(()=>[tea,stock,boiling]),[before+1,30,false],'collection is not a request for a new brew');
  await btn('Увеличить количество').focus();await held('Enter',2);assert.equal(await p.evaluate(()=>brewQuantity),3);
  await btn('Уменьшить количество').focus();await held('Enter',2);assert.equal(await p.evaluate(()=>brewQuantity),1);
  assert.deepEqual(errors,[]);console.log('PASS held Enter, deliberate repeat, native Space and quantity keys:',file);
  await context.close();
 }}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
