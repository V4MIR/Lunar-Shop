'use strict';
const assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const files=process.argv.length>2?process.argv.slice(2):['prototype.html','prototype-stocked.html','prototype-unlocked.html'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{for(const file of files){
  const c=await browser.newContext({viewport:{width:1280,height:720},offline:true}),p=await c.newPage(),errors=[];
  p.setDefaultTimeout(7500);p.on('pageerror',err=>errors.push(err.message));
  const ev=s=>p.evaluate(s),btn=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first(),click=name=>btn(name).click();
  await p.clock.install();await p.goto(pathToFileURL(file).href);
  await click('Новая игра');await click(/Слот 1/);await p.waitForFunction(()=>activeSlot&&!slotOpening);
  if(await btn('Начать').isVisible())await click('Начать');
  if(await btn('Пропустить обучение').isVisible())await click('Пропустить обучение');
  await ev("page='home';completedOrders=48;legacyProgress=48;for(const id of Object.keys(potionData)){completedPotionOrders.add(id);potionStock[id]=20}fairProject.delivered=2;commissionIndex=ferryStart;tea=20;render()");
  // Check integer rounding independently, including every .5 tie and bonus level.
  await ev("window.testRates=[];for(const type of ['normal','large','mixed'])for(let level=0;level<dealBonus.length;level++){upgradeLevels.deals=level;for(const id of ['winter_warmth','precise','wind','echo'])for(const other of ['dream','wind','echo','night'])for(const q of [1,2,3]){const items=type==='mixed'?[{id,quantity:q},{id:other,quantity:1}]:[{id,quantity:q}],order={type,id,items,quantity:q};const amount=items.reduce((sum,x)=>sum+potionRewards[x.id]*x.quantity,0);testRates.push([amount,type,dealBonus[level],orderReward(order)])}}");
  for(const [amount,type,bonus,actual] of await ev('testRates')){
   const numerator=BigInt(amount)*BigInt(type==='mixed'?115:type==='large'?110:100)*BigInt(100+bonus);
   assert.equal(actual,Number((numerator+5000n)/10000n),[file,amount,type,bonus].join(':'));
  }
  await ev("Object.assign(upgradeLevels,{queue:0,brew_collect:0,supplier:1,capacity:1});finishedBrews.length=0;finishedBrews.push({recipe:'tea',quantity:1});boiling=false;brewReady=true;brewingRecipe='tea';labRecipe='wind';brewQuantity=1;stock=2;cropStock.spring_root=1;purchasedIngredients.wind_feather=0;coins=50;labMode='cauldron';page='lab';render()");
  const teaBefore=await ev('tea');
  await btn('Собрать зелье').dblclick();
  assert.deepEqual(await ev('[tea,coins,stock,cropStock.spring_root,boiling]'),[teaBefore+1,50,2,1,false]);
  assert(await btn(/Купить и варить/).isEnabled());
  await click(/Купить и варить/);
  assert.deepEqual(await ev('[coins,stock,cropStock.spring_root,boiling]'),[42,0,0,true]);
  await ev("Object.assign(upgradeLevels,{slot:0});for(const id of Object.keys(potionData))potionStock[id]=99;tea=99;orderSelected=2;ensureOrders();page='orders';render()");
  const fulfilled=await ev('completedOrders');await btn('Выполнить').dblclick();
  assert.equal(await ev('completedOrders'),fulfilled+1);
  await click('Выполнить');assert.equal(await ev('completedOrders'),fulfilled+2);
  // Same action, same position: +/- remain fast and repeatable.
  await ev("boiling=false;brewReady=false;finishedBrews.length=0;page='lab';labRecipe='tea';stock=30;brewQuantity=1;upgradeLevels.capacity=2;render()");
  await btn('Увеличить количество').dblclick();assert.equal(await ev('brewQuantity'),3);
  await btn('Уменьшить количество').dblclick();assert.equal(await ev('brewQuantity'),1);
  // A confirmation applies neither to a mature crop nor to an identical crop replanted by the helper.
  for(const automation of [false,true]){
   await ev("page='garden';stock=0;Object.assign(upgradeLevels,{planter:1,gardener:"+(automation?1:0)+"});gardenAutomation.replant=true;gardenAutomation.harvest=true;startPlanting(beds[0],plants[0]);render()");
   await click(/Отмена посадки/);
   await ev('beds[0].end=Date.now()-1;syncProductionClock()');
   const actual=await ev('[beds[0].state,beds[0].end,stock]');
   assert.equal(actual[0],automation?'growing':'ready');
   await click('Освободить');assert.deepEqual(await ev('[beds[0].state,beds[0].end,stock]'),actual);
  }
  await ev("startPlanting(beds[0],plants[0]);render()");await click(/Отмена посадки/);await click('Освободить');
  assert.equal(await ev('beds[0].state'),'empty');
  // Same stale destructive confirmation for a mirror cycle.
  await ev("afterFair.completed.add('orchard');beds[0].plant='mirror_flower';beds[0].sample='sun';startMirrorCycle(beds[0],Date.now());upgradeLevels.gardener=0;render()");
  await click('Освободить грядку');await ev('beds[0].end=Date.now()-1;syncProductionClock()');await click('Освободить');
  assert.equal(await ev('beds[0].state'),'ready');
  // Dock fee and displayed stock both change while the dialog is still open; don't rebuild it.
  await ev("Object.assign(afterFair,{sailed:true,master:true,legacyStage:3,offers:[]});commissionIndex=commissions.length;afterFair.used.add('crossing');afterFair.completed.add('crossing');afterFair.completed.add('orchard');orders[1]={id:'sun',quantity:1,customer:'Тест'};for(const id of Object.keys(potionData))potionStock[id]=0;potionStock.lunar_essence=0;upgradeLevels.distill_collect=1;upgradeLevels.brew_collect=1;page='orders';render();showDockOrders()");
  const dialog=p.getByRole('dialog',{name:'Заказы Саввы'}),offer=dialog.getByRole('button',{name:/Взять заказ/}).first();
  assert(await offer.isDisabled());assert(await btn('К кубу').isVisible());assert.match(await dialog.innerText(),/Нужно сварить/);
  const identity=await offer.elementHandle();
  await ev("finishedBrews.push({recipe:afterFair.offers[0],quantity:1});brewReady=true;finishedDistills.push('lunar_essence');distillReady='lunar_essence';");
  await p.clock.runFor(300);
  assert(await offer.isEnabled());assert.equal(await dialog.getByRole('button',{name:'К кубу'}).count(),0);
  assert.match(await dialog.locator('section').first().innerText(),/Можно сдать/);
  assert(await identity.evaluate(node=>node.isConnected));await offer.click();assert.deepEqual(await ev('[orders[1].goal,potionCount("lunar_essence")]'),['dock',0]);
  // The actual finished potion moves into stock while reading the legacy dialog.
  await ev("afterFair.master=false;afterFair.legacyStage=0;potionStock.legacy=0;page='orders';render();legacyDialog()");
  const box=p.getByRole('dialog',{name:'Шкатулка алхимика'});
  assert(await btn('К котлу').isVisible());await ev("finishedBrews.push({recipe:'legacy',quantity:1});brewReady=true");
  await p.clock.runFor(300);assert.match(await box.innerText(),/1 \/ 1/);assert(await btn('Выпить').isVisible());
  await click('Выпить');assert.deepEqual(await ev('[afterFair.legacyStage,potionCount("legacy")]'),[1,0]);
  await click('Создать ключ');await click('Открыть');assert.equal(await ev('afterFair.legacyStage'),3);assert.deepEqual(errors,[],file);console.log('PASS action identity, bed generations, live dialogs, reward rounding: '+file);
  await c.close();
 }}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
