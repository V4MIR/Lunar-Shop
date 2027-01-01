'use strict';
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const files=process.argv.length>2?process.argv.slice(2):['prototype.html','prototype-stocked.html','prototype-unlocked.html'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  for(const name of files){
   const ctx=await browser.newContext({viewport:{width:1280,height:720},offline:true});
   const p=await ctx.newPage(),errors=[];
   p.setDefaultTimeout(7500);
   p.on('pageerror',err=>errors.push(err.message));
   const ev=s=>p.evaluate(s),button=n=>p.getByRole('button',{name:n,exact:typeof n==='string'}).first(),click=n=>button(n).click();
   const edge=async(n,due)=>{
    const b=await button(n).boundingBox();assert(b,String(n));
    await p.mouse.move(b.x+b.width/2,b.y+b.height/2);
    await ev(due+'=Date.now()+80');await p.mouse.down();await p.clock.runFor(220);await p.mouse.up();
   };
   const saved=async what=>{
    const diff=await ev(()=>{
     if(!activeSlot)return 'slot closed';
     const snap=JSON.parse(localStorage.getItem(activeSlot.key));
     if(!validSlotState(snap))return 'invalid persisted data';
     const now=slotSnapshot(Date.now()),keys=['coins','completedOrders','orders','tea','stock','potionStock','cropStock','groundStock','purchasedIngredients','mirrorStock','afterFair','fairProject','brewQueue','grindQueue','distillQueue','labRecipe','distillRecipe','brewQuantity','grindIngredient','grindQuantity','requestedPowder','distillQuantity'];
     return keys.filter(key=>JSON.stringify(snap[key])!==JSON.stringify(now[key]));
    });
    assert.deepEqual(diff,[],what);
   };
   await p.clock.install();await p.goto(pathToFileURL(name).href);await click('Новая игра');await click(/Слот 1/);
   await p.waitForFunction(()=>activeSlot&&!slotOpening);
   if(await button('Начать').isVisible())await click('Начать');
   if(await button('Пропустить обучение').isVisible())await click('Пропустить обучение');
   await p.clock.pauseAt(new Date(await ev('Date.now()+500')));
   console.log(name);
   await ev(()=>{
    completedOrders=48;legacyProgress=48;reputationBase=4;fairProject.route='warm';fairProject.delivered=2;commissionIndex=ferryStart;
    for(const id of Object.keys(potionData)){completedPotionOrders.add(id);if(id!=='tea')potionStock[id]=0}
    for(const id of Object.keys(essenceRecipes))potionStock[id]=0;
    orders=[];ensureOrders();orderSelected=0;upgradeLevels={capacity:2,brew_collect:1,gardener:1,planter:1};
    gardenAutomation.harvest=true;gardenAutomation.replant=true;brewAutomation=true;
    afterFair.completed.add('orchard');Object.assign(beds[0],{plant:'mirror_flower',sample:'night'});
    startMirrorCycle(beds[0],Date.now());potionStock.sun=1;
    page='garden';render();
   });
   // Opening the dialog must not reserve a real potion. Completing a copy invalidates the consent.
   await click('Сменить образец');await click(/^Капля солнца/);await edge('Сменить','beds[0].end');
   assert.deepEqual(await ev('[beds[0].sample,beds[0].state,potionStock.sun,mirrorCount("night")]'),['night','growing',1,1]);
   await saved('sample change across a cycle');
   await p.keyboard.press('Escape');
   // An inventory confirmation and an auto-collected potion both touch the same count.
   await ev("page='inventory';tab='potions';selected='potion_sun';startBrew({recipe:'sun',quantity:1});render()");
   await click('Удалить Капля солнца');await edge('Удалить','brewEnd');
   assert.deepEqual(await ev('[potionStock.sun,boiling,finishedBrews.length]'),[1,false,0]);
   await saved('simultaneous harvest and deletion');
   // Supply and automatic harvest are settled before charging the order.
   await ev("page='orders';orderSelected=0;stock=5;tea=1;coins=100;startPlanting(beds[1],plants[0]);render()");
   await edge('Выполнить','beds[1].end');
   assert.deepEqual(await ev('[stock,tea,coins,completedOrders]'),[3,0,109,49]);
   await saved('leaf order');
   // Mixed order: the first missing ingredient is auto-collected while the shortcut is held.
   await ev("orders[2]={id:'wind',type:'mixed',quantity:1,customer:'Лея',items:[{id:'wind',quantity:1},{id:'dream',quantity:1}]};orderSelected=2;startBrew({recipe:'wind',quantity:1});render()");
   await edge('К рецепту','brewEnd');
   assert.deepEqual(await ev('[page,labRecipe,potionStock.wind,potionStock.dream]'),['lab','dream',1,0]);
   await saved('mixed target');
   await click('Назад');
   assert.equal(await ev('orderSelected'),2);
   await ev("startBrew({recipe:'dream',quantity:1});render()");
   await edge('К рецепту','brewEnd');
   assert.deepEqual(await ev('[page,orderSelected,orderReady(orders[2])]'),['orders',2,true]);
   await saved('fully supplied order');
   await ev("orderSelected=0;tea=1;stock=2;startPlanting(beds[1],plants[0]);render()");
   await edge('В сад','beds[1].end');
   assert.deepEqual(await ev('[page,orderReady(orders[0])]'),['orders',true]);
   await ev('tea=0');
   // Switching between the same cube and a recipe when an input auto-collects.
   await ev("page='lab';labMode='distillery';distillRecipe='lunar_essence';afterFair.completed.add('crossing');distillQuantity=3;mirrorStock.night=0;startBrew({recipe:'night',quantity:1});render()");
   await edge('К рецепту: Ночной взгляд','brewEnd');
   assert.deepEqual(await ev('[labRecipe,brewQuantity,potionStock.night,distillQuantity]'),['night',2,1,3]);
   await saved('cube ingredient target');
   await click('Назад');assert.deepEqual(await ev('[labMode,distillRecipe,distillQuantity]'),['distillery','lunar_essence',3]);
   // The same boundary in both other directions, for essences and ground ingredients.
   await ev("page='lab';labMode='cauldron';labRecipe='sight';brewQuantity=3;potionStock.precision=0;upgradeLevels.distill_collect=1;runDistillation({id:'precision',quantity:1});render()");
   await edge('К кубу: Эссенция точной работы','distillBatch.end');
   assert.deepEqual(await ev('[labMode,distillRecipe,distillQuantity,potionStock.precision]'),['distillery','precision',2,1]);
   await saved('cauldron to cube');
   await click('Назад');assert.deepEqual(await ev('[labMode,labRecipe,brewQuantity]'),['cauldron','sight',3]);
   await ev("labRecipe='night';groundStock.rainbow_powder=0;upgradeLevels.grind_collect=1;purchasedIngredients.prismatic_crystal=6;scheduleGrind('prismatic_crystal',1);render()");
   await edge('Измельчить в ступке: Радужный порошок','grindingEnd');
   assert.deepEqual(await ev('[labMode,grindIngredient,grindQuantity,groundStock.rainbow_powder]'),['mortar','prismatic_crystal',2,1]);
   await saved('cauldron to mortar');
   // A totally resolved shortage no longer redirects to the garden.
   await ev("labMode='cauldron';labRecipe='tea';brewQuantity=1;stock=0;startPlanting(beds[1],plants[0]);render()");
   await edge('Вырастить в саду: Мятнолист','beds[1].end');
   assert.deepEqual(await ev('[page,labMode,stock]'),['lab','cauldron',3]);
   // Clicking cancel while the front batch is moved to the active slot cannot refund it.
   await ev("page='lab';labMode='cauldron';labRecipe='tea';stock=6;upgradeLevels.queue=2;scheduleBrew('tea',1);scheduleBrew('tea',1);scheduleBrew('tea',1);render()");
   await click('Открыть очередь котла');
   await edge('Отменить','brewEnd');
   assert.deepEqual(await ev('[tea,stock,boiling,brewQueue.length]'),[1,0,true,1]);
   await click('Отменить');await click('Готово');assert.deepEqual(await ev('[tea,stock,boiling,brewQueue.length]'),[1,2,true,0]);
   await saved('queue cancel');
   // A selected batch for a real large order stays separate from the active tea.
   await ev("upgradeLevels.queue=0;upgradeLevels.brew_collect=0;orders[2]={id:'wind',quantity:3,type:'large',customer:'Лея'};orderSelected=2;potionStock.wind=0;page='orders';render()");
   await click('К рецепту');assert.deepEqual(await ev('[labRecipe,brewQuantity,brewingRecipe,activeBrewQuantity]'),['wind',3,'tea',1]);
   await saved('target before reload');
   const snapshot=await ev('JSON.parse(localStorage.getItem(activeSlot.key))');
   const restart=async state=>{
    await p.reload();
    if(state)await p.evaluate(s=>localStorage.setItem(legacySaveKey+':slot:1',JSON.stringify({...s,savedAt:Date.now()})),state);
    await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);
    if(await button('Продолжить').isVisible())await click('Продолжить');
    await click('Открыть ЛАБОРАТОРИЯ');
   };
   await restart();
   assert.deepEqual(await ev('[labRecipe,brewQuantity,brewingRecipe,activeBrewQuantity,orders[2].quantity]'),['wind',3,'tea',1,3]);
   assert.deepEqual(await ev('[distillRecipe,distillQuantity,grindIngredient,grindQuantity]'),['lunar_essence',3,'prismatic_crystal',2]);
   const old={...snapshot};
   for(const key of ['brewQuantity','distillQuantity','grindIngredient','grindQuantity','requestedPowder'])delete old[key];
   await restart(old);assert.deepEqual(await ev('[brewQuantity,distillQuantity,grindIngredient,grindQuantity,requestedPowder]'),[1,1,null,1,0]);
   await restart({...snapshot,brewQuantity:50,distillQuantity:50,grindQuantity:50,requestedPowder:50});
   assert.deepEqual(await ev('[brewQuantity,distillQuantity,grindQuantity,requestedPowder]'),[3,3,3,3]);
   assert.deepEqual(errors,[]);
   console.log('PASS deferred confirmations, live recipe deficits, queue safety, reload and selection limits');
   await ctx.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
