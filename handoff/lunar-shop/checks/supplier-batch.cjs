// Run from the project root using Node.js.
const fs=require('fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:(process.env.CHROME_PATH || undefined)});
 for(const file of ['prototype.html','prototype-stocked.html','prototype-unlocked.html']){
  for(const block of fs.readFileSync(file,'utf8').match(/<script>([\s\S]*?)<\/script>/g)||[])new Function(block.slice(8,-9));
  const p=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
  p.setDefaultTimeout(4000);p.on('pageerror',e=>{errors.push(e.message);console.error(e)});p.on('requestfailed',r=>errors.push(r.url()));
  await p.clock.install();await p.goto(pathToFileURL(file).href);
  const ev=s=>p.evaluate(s),btn=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first(),click=name=>btn(name).click();
  async function shot(name){
   if(file!=='prototype.html')return;
   for(const width of [1920,1280]){
    await p.setViewportSize({width,height:width*9/16});await ev('document.fonts.ready');await p.waitForTimeout(200);
    await Promise.resolve({path:'tmp/final-review/supplier-batch-'+name+'-'+width+'.png'});
   }
  }
  await click('Новая игра');await click(/Слот 1/);await p.waitForFunction(()=>activeSlot&&!slotOpening);if(file==='prototype.html')await click('Начать');
  await ev("completedOrders=12;legacyProgress=36;commissionIndex=commissions.filter(c=>c.gate!==null&&c.gate<=legacyProgress).length;['sun','wind','rainbow'].forEach(id=>completedPotionOrders.add(id));coins=620;upgradeLevels.supplier=0;Object.assign(upgradeLevels,{queue:1,grinding:1,capacity:2,bulk:1,mortar_capacity:1});purchasedIngredients={};stock=20;cropStock={spring_root:20,moon_lavender:20};saveGame()");
  await p.reload();await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);
  assert(await ev('commissionIndex===ferryStart&&orderProgress()>=30'));
  assert.deepEqual(await ev("[scheduleBrew('wind',3),mortarBatchLimit('prismatic_crystal'),coins,stock]"),[false,0,620,20]);
  await click('Улучшения');await click('Торговля');await click('Постоянный поставщик');await shot('upgrade');await click('Купить');
  assert.equal(await ev('coins'),500);
  await ev("saveGame();const legacy=JSON.parse(localStorage.getItem(activeSlot.key));legacy.supplier={enabled:true,budget:400,spent:0,targets:{wind_feather:40}};localStorage.setItem(activeSlot.key,JSON.stringify(legacy));activeSlot=null");
  await p.reload();await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);await p.clock.fastForward(3500);
  assert.deepEqual(await ev("[coins,ingredientCount('wind_feather'),upgradeLevels.supplier,'supplier' in JSON.parse(localStorage.getItem(activeSlot.key))]"),[500,0,1,false]);
  await click('Открыть ЛАБОРАТОРИЯ');await ev("labRecipe='wind';brewQuantity=3;render()");
  await shot('brew');await click(/Купить и варить · 22/);
  assert.deepEqual(await ev("[coins,stock,cropStock.spring_root,ingredientCount('wind_feather'),boiling]"),[478,14,17,0,true]);
  await ev("purchasedIngredients.wind_feather=1;render()");await click(/Купить и в очередь · 16/);
  assert.deepEqual(await ev("[coins,stock,brewQueue.length,purchasedIngredients.wind_feather]"),[462,8,1,0]);
  await click('Открыть очередь котла');await click('Отменить');await click('Готово');await p.clock.fastForward(1500);
  assert.deepEqual(await ev("[coins,stock,brewQueue.length,purchasedIngredients.wind_feather]"),[462,14,0,3]);
  await ev("labRecipe='underwater_breath';brewQuantity=3;purchasedIngredients.moon_dew=4;render()");
  // Two dew at full price, three pearls at 10% off, rounded up.
  await shot('mixed');await click(/Купить и в очередь · 52/);
  assert.deepEqual(await ev("[coins,ingredientCount('moon_dew'),ingredientCount('deep_pearl'),cropStock.moon_lavender]"),[410,0,0,14]);
  await click('Ступка');await click('Выбрать ингредиент');await click('Призматический кристалл');
  for(let i=1;i<6;i++)await click('Увеличить количество');
  await shot('grind');await click(/Купить и измельчить · 76/);
  await ev("purchasedIngredients.prismatic_crystal=4;render()");await click(/Купить и в очередь · 28/);
  assert.deepEqual(await ev("[coins,activeGrind.quantity,grindQueue.length,ingredientCount('prismatic_crystal')]"),[306,6,1,0]);
  await click('Открыть очередь ступки');await click('Отменить');await click('Готово');
  assert.deepEqual(await ev("[coins,grindQueue.length,ingredientCount('prismatic_crystal')]"),[306,0,6]);
  await ev("coins=1;purchasedIngredients.prismatic_crystal=0;render()");
  assert(await btn(/Купить и в очередь · 76/).isDisabled());
  assert.deepEqual(await ev("[scheduleGrind('prismatic_crystal',6),scheduleBrew('underwater_breath',3),coins,cropStock.moon_lavender]"),[false,false,1,14]);
  await ev("coins=200;cropStock.moon_lavender=0;labMode='cauldron';render()");
  assert.equal(await p.getByRole('button',{name:/Купить и /}).count(),0);
  assert.deepEqual(await ev("[scheduleBrew('underwater_breath',3),coins,ingredientCount('moon_dew'),scheduleGrind('stoneflower',1)]"),[false,200,0,false]);
  await ev("cropStock.moon_lavender=20;render()");await click(/Купить и в очередь · 76/);
  assert.deepEqual(await ev("[scheduleBrew('underwater_breath',3),coins,brewQueue.length]"),[false,124,2]);
  await ev("saveGame()");await p.reload();await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);
  assert.deepEqual(await ev("[coins,brewQueue.length,ingredientCount('moon_dew')]"),[124,2,0]);
  await click('Открыть ИНГРЕДИЕНТЫ');await click('Открыть Магазин');await click('Товар: Перо ветра');await click('Купить за 8');
  assert.deepEqual(await ev("[coins,ingredientCount('wind_feather')]"),[116,4]);
  assert.equal(await btn('Поставщик').count(),0);
  await ev("brewEnd=Date.now()-40000;saveGame(Date.now()-41000);activeSlot=null");
  await p.reload();await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);
  assert.deepEqual(await ev("[coins,brewingRecipe,ingredientCount('deep_pearl'),ingredientCount('moon_dew')]"),[116,'underwater_breath',0,0]);
  await ev("legacyProgress=0;commissionIndex=0;fairProject.delivered=0;fairProject.route=null;completedPotionOrders.clear();completedOrders=2;stock=20;purchasedIngredients={}");
  assert.deepEqual(await ev("[scheduleBrew('wind',1),scheduleGrind('prismatic_crystal',1),batchQuote([['moon_dew',1]]),coins]"),[false,false,null,116]);
  assert.deepEqual(errors,[]);await p.close();console.log('PASS',file);
 }
 await browser.close();
})().catch(err=>{console.error(err);process.exit(1)});
