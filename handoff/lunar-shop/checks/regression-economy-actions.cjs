'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const sources=process.argv.length>2?process.argv.slice(2):['prototype.html','prototype-stocked.html','prototype-unlocked.html'];
const failures=[];
const test=(what,actual,expected)=>{
 try{assert.deepEqual(actual,expected)}catch(e){failures.push({what,actual,expected});console.error('FAIL',what,JSON.stringify(actual),'expected',JSON.stringify(expected))}
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  for(const name of sources){
   const file=path.resolve(name),errors=[];
   const html=fs.readFileSync(file,'utf8');
   for(const [,snippet] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(snippet);
   const ctx=await browser.newContext({offline:true,viewport:{width:1280,height:720}});
   const p=await ctx.newPage();
   p.setDefaultTimeout(7500);
   p.on('pageerror',err=>errors.push(err.message));
   p.on('requestfailed',request=>{if(/\.(png|svg|ttf|woff2?)($|\?)/.test(request.url()))errors.push(request.url())});
   p.on('console',message=>{if(message.type()==='error')errors.push(message.text())});
   const ev=s=>p.evaluate(s),button=title=>p.getByRole('button',{name:title,exact:typeof title==='string'}).first(),click=title=>button(title).click();
   await p.clock.install();await p.goto(pathToFileURL(file).href);
   await click('Новая игра');await click(/Слот 1/);await p.waitForFunction(()=>activeSlot&&!slotOpening);
   if(await button('Начать').isVisible())await click('Начать');
   if(await button('Пропустить обучение').isVisible())await click('Пропустить обучение');
   await p.clock.pauseAt(new Date((await ev("Date.now()"))+500));
   await p.evaluate(()=>document.fonts.ready);
   test('Lora',await ev('document.fonts.check("22px Lora")'),true);
   console.log(name);
   await ev("page='home';coins=999;upgradeLevels={};render()");
   await click('Улучшения');await click('Плодородная почва');
   await button('Купить').dblclick({delay:45});
   test('double click on soil',await ev('[coins,upgradeLevels.soil]'),[889,1]);
   if(await button('Купить').isVisible()){await click('Купить');test('new click to buy II',await ev('[coins,upgradeLevels.soil]'),[539,2])}
   await ev("page='home';orders=[];orderSelected=0;tea=3;stock=19;completedOrders=0;legacyProgress=0;commissionIndex=0;reputationBase=4;completedPotionOrders.clear();fairProject.delivered=0;fairProject.route=null;render()");
   const card=await button(/Открыть ЗАКАЗЫ/i).boundingBox();
   await button(/Открыть ЗАКАЗЫ/i).dblclick({position:{x:card.width*.5,y:card.height-13},delay:35});
   test('enter board without delivering',await ev('[page,completedOrders,tea]'),['orders',0,3]);
   await ev("orders=[];completedOrders=4;commissionIndex=0;completedPotionOrders.clear();potionStock.sun=potionStock.dream=1;ensureOrders();orderSelected=2;page='orders';render()");
   const chosen=await ev('orders[2].id');
   await click('Выполнить');
   test('offer after first mind delivery',await ev('orders.map(o=>o.id)'),['tea','wind',chosen==='sun'?'dream':'sun']);
   // The next two deliveries use the real protected slot. Eight points alone do not open the cat recipe.
   await ev("potionStock.wind=1;render()");
   await click(/Ветреный эликсир × 1/);await click('Выполнить');
   test('commission before the first gate',await ev("[orderSelected,reputation(),orderProgress(),commissionIndex,orders[1].commission,potionRecipeOpen('cat')]"),[1,8,7,0,'morning',false]);
   await ev("potionStock.sun=2;potionStock.dream=1;render()");
   test('short by one bottle',await button('Выполнить').isDisabled(),true);
   await ev("potionStock.dream=2;render()");
   const [funds,reward,count]=await ev('[coins,orderReward(orders[1]),completedOrders]');
   await button('Выполнить').dblclick({delay:35});
   test('one commission per gesture',await ev("[commissionIndex,potionStock.dream,potionStock.sun,coins,completedOrders,potionRecipeOpen('cat')]"),[1,0,0,funds+reward,count+1,true]);
   test('persisted commission',await ev("JSON.parse(localStorage.getItem(activeSlot.key)).commissionIndex"),1);
   await ev("completedOrders=50;legacyProgress=50;commissionIndex=ferryStart;for(const id of Object.keys(potionData))completedPotionOrders.add(id);fairProject.delivered=2;orders=[];ensureOrders();Object.assign(upgradeLevels,{queue:2,capacity:2});stock=10;cropStock.sunflower=4;brewQueue.length=0;boiling=false;finishedBrews.length=0;brewReady=false;scheduleBrew('tea',1);scheduleBrew('tea',1);scheduleBrew('sun',1);labMode='cauldron';labRecipe='tea';page='lab';render()");
   await click('Открыть очередь котла');
   const cancel=await button('Отменить').boundingBox();
   await button('Отменить').dblclick({position:{x:cancel.width/2,y:cancel.height-2},delay:35});
   test('cancel only first queue item',await ev('[brewQueue.map(x=>x.recipe),stock,cropStock.sunflower]'),[['sun'],7,2]);
   await click('Готово');
   await ev("page='shop';shopSelected='wind_feather';coins=100;shopQuantity=1;purchasedIngredients.wind_feather=0;render()");
   await button('Купить за 8').dblclick({delay:35});
   test('single shop purchase',await ev('[coins,purchasedIngredients.wind_feather]'),[92,1]);
   await button('+').dblclick();test('shop steppers',await ev('shopQuantity'),3);
   await ev("page='lab';labRecipe='wind';brewQuantity=1;brewQueue.length=0;Object.assign(upgradeLevels,{bulk:1,supplier:1});stock=10;coins=100;cropStock.spring_root=10;purchasedIngredients.wind_feather=0;render()");
   await button(/Купить и в очередь/).dblclick({delay:35});
   test('one supplier purchase per gesture',await ev('[coins,stock,cropStock.spring_root,brewQueue.length]'),[92,8,9,1]);
   const at=await button(/Купить и в очередь/).boundingBox();
   await p.mouse.move(at.x+at.width/2,at.y+at.height/2);
   await p.mouse.down();await p.clock.runFor(1140);await p.mouse.up();
   test('hold across cauldron tick',await ev('[coins,stock,cropStock.spring_root,brewQueue.length]'),[84,6,8,2]);
   await p.clock.runFor(250);
   await button(/Купить и в очередь/).focus();await p.keyboard.down('Space');await p.clock.runFor(1140);await p.keyboard.up('Space');
   test('hold Space across cauldron tick',await ev('[coins,stock,cropStock.spring_root,brewQueue.length]'),[76,4,7,3]);
   await p.clock.runFor(250);
   await ev("page='garden';upgradeLevels.planter=0;upgradeLevels.gardener=0;startPlanting(beds[0],plants[0]);render()");
   const sow=await button('Посадить').boundingBox();
   await p.mouse.move(sow.x+sow.width/2,sow.y+sow.height/2);
   await p.mouse.down();await p.clock.runFor(1140);await p.mouse.up();
   test('hold across garden tick',await button(/^Мятнолист/).isVisible(),true);
   await p.keyboard.press('Escape');
   const expire="beds[0].end=Date.now()-1;lastProductionWall=Date.now();lastProductionMonotonic=Math.floor(performance.now())";
   for(const auto of [0,1]){
    await ev("page='garden';stock=0;upgradeLevels.soil=0;upgradeLevels.gardener=upgradeLevels.planter="+auto+";gardenAutomation.harvest=gardenAutomation.replant=true;startPlanting(beds[0],plants[0]);render();"+expire);
    await click(/Отмена посадки/);
    if(await button('Освободить').isVisible())await click('Освободить');
    test('maturity before cancel dialog '+auto,await ev('[beds[0].state,stock]'),auto?['growing',3]:['ready',0]);
    await p.clock.runFor(200);
   }
   await ev("afterFair.completed.add('orchard');upgradeLevels.gardener=0;Object.assign(beds[0],{plant:'mirror_flower',sample:'sun'});startMirrorCycle(beds[0],Date.now());render();"+expire);
   await click('Освободить грядку');
   if(await button('Освободить').isVisible())await click('Освободить');
   test('mirror maturity before cancel dialog',await ev('beds[0].state'),'ready');
   test('browser errors',errors,[]);
   await ctx.close();
  }
 }finally{await browser.close()}
 assert.equal(failures.length,0);
 console.log('PASS economy actions in all builds');
})().catch(err=>{console.error(err);process.exitCode=1});
