'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const files=process.argv.slice(2).length?process.argv.slice(2):['prototype.html','prototype-stocked.html','prototype-unlocked.html'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
 for(const file of files){
  for(const [,js] of fs.readFileSync(file,'utf8').matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new Function(js);
  const c=await browser.newContext({viewport:{width:1280,height:720}});
  const p=await c.newPage(),errors=[];p.setDefaultTimeout(5000);
  p.on('pageerror',e=>errors.push(String(e)));
  const ev=s=>p.evaluate(s), btn=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first(),click=name=>btn(name).click();
  const panel=p.locator('#lab-option-picker'), text=()=>p.locator('#view').innerText();
  const assertPicker=async name=>assert((await panel.getAttribute('aria-label')).includes(name));
  const assertNoQuantityChange=async()=>{assert.equal(await btn('Уменьшить количество').count(),0);assert.equal(await btn('Увеличить количество').count(),0)};
  await p.clock.install();await p.goto(pathToFileURL(file).href);
  await click('Новая игра');await click(/Слот 1/);await p.waitForFunction(()=>activeSlot&&!slotOpening);
  if(await btn('Начать').isVisible())await click('Начать');
  if(await btn('Пропустить обучение').isVisible())await click('Пропустить обучение');
  await ev("page='home';render()");
  if(!file.includes('unlocked')){
   await click('Открыть ИНГРЕДИЕНТЫ');await click('Открыть Магазин');await click('К заказам');await click('Назад');
   assert.equal(await ev('page'),'shop');
   await click('Назад');await click('Назад');
   assert.equal(await ev('page'),'home');
  }
  await click('Улучшения');await click('Сад');await click('Плодородная почва');
  assert(!(await text()).includes('\\nДругие растения'));
  await click('Назад');
  // Valid late state with queue upgrades deliberately not purchased.
  await ev("Object.assign(upgradeLevels,{queue:0,brew_collect:0,capacity:1,speed:0,grinding:0,grind_collect:0,mortar_capacity:0,distill_queue:0,distill_collect:0,supplier:0});completedOrders=30;legacyProgress=36;['sun','wind','rainbow'].forEach(id=>completedPotionOrders.add(id));fairProject.delivered=2;commissionIndex=ferryStart;stock=80;tea=0;potionStock.dream=0;purchasedIngredients.prismatic_crystal=1;cropStock.stoneflower=10;groundStock.stoneflower_powder=0;labRecipe='tea';brewQuantity=2;labMode='cauldron';page='home';render()");
  await click('Открыть ЛАБОРАТОРИЯ');await click('Варить');
  assert.deepEqual(await ev('[brewingRecipe,activeBrewQuantity]'),['tea',2]);
  await assertPicker('Мятный чай');await assertNoQuantityChange();assert((await text()).includes('Количество: 2'));
  assert((await text()).includes('Ингредиенты использованы'));
  await click('К заказам');
  await ev("orders[1]={id:'dream',quantity:1,customer:'Пекарь Тихон'};orderSelected=1;render()");
  await click('К рецепту');
  assert.equal(await ev('labRecipe'),'dream');await assertPicker('Мятный чай');
  await assertNoQuantityChange();assert(await panel.isDisabled());
  await click('Все рецепты'); assert.equal(await ev('selectedPotion'),'tea');await click('Назад');
  await p.clock.fastForward(16000);
  await assertPicker('Мятный чай');assert(await panel.isDisabled());assert((await text()).includes('Количество: 2'));
  await click('Собрать зелье');assert.equal(await ev('tea'),2);await assertPicker('Ловец снов');assert(!(await panel.isDisabled()));
  // Mortar processes actual ingredient while a subsequent request has a different target.
  await click('Ступка');await click('Выбрать ингредиент');await click('Призматический кристалл');await click('Измельчить');
  assert.deepEqual(await ev('[activeGrind.ingredient,activeGrind.quantity]'),['prismatic_crystal',1]);
  await assertPicker('Призматический кристалл');await assertNoQuantityChange();
  await click('Котёл');await click(/выбрать зелье/);await click('Огненный покров');
  await click(/Измельчить в ступке: Порошок камнецвета/);
  assert.equal(await ev('grindIngredient'),'stoneflower');await assertPicker('Призматический кристалл');
  assert((await text()).includes('Количество: 1'));await assertNoQuantityChange();assert(await panel.isDisabled());
  assert.equal(await btn(/Купить в магазине/).count(),0);assert.equal(await btn(/Вырастить в саду/).count(),0);
  await p.clock.fastForward(21000);await assertPicker('Призматический кристалл');assert(await panel.isDisabled());
  const before=await ev('groundStock.rainbow_powder');
  await click('Собрать измельчённые ингредиенты');assert.equal(await ev('groundStock.rainbow_powder'),before+1);
  await assertPicker('Камнецвет');assert(!(await panel.isDisabled()));
  // Distill: ingredients have already been consumed and no input links should appear.
  await ev("Object.assign(potionStock,{night:1,dream:1,weather:1,sun:1,lunar_essence:0,solar_essence:0});distillRecipe='lunar_essence';distillQuantity=1;render()");
  await click('Перегонный куб');await click('Перегнать');
  await assertPicker('Эссенция лунного света');assert((await text()).includes('Ингредиенты использованы'));
  assert.equal(await btn(/К рецепту:/).count(),0);assert.deepEqual(await ev('[potionStock.night,potionStock.dream]'),[0,0]);
  await click('К заказам');await ev("afterFair.route='orchard';afterFair.done=false;syncAfterFairOrder();orderSelected=1;render()");
  assert.equal(await ev('orderReward(orders[1])'),150);
  await click('К кубу');await assertPicker('Эссенция лунного света');assert.equal(await ev('distillRecipe'),'solar_essence');
  await click('Все рецепты');assert.equal(await ev('selectedEssence'),'lunar_essence');await click('Назад');
  await p.clock.fastForward(26000);await assertPicker('Эссенция лунного света');
  assert.equal(await btn(/К рецепту:/).count(),0);await click('Собрать эссенцию');await assertPicker('Эссенция ясного неба');assert.equal(await ev('potionStock.lunar_essence'),1);
  assert.deepEqual(errors,[]);await c.close();console.log('PASS production UI',file);
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
