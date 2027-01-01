'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const files=process.argv.slice(2).length?process.argv.slice(2):['prototype.html','prototype-stocked.html','prototype-unlocked.html'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try {for(const file of files){
  const c=await browser.newContext({viewport:{width:1280,height:720}}),errors=[];
  try {
   const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(4500);
   const ev=s=>p.evaluate(s),b=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first();
   const click=async n=>{try{await b(n).click()}catch(e){throw Error(file+' '+String(n)+' '+await ev("page+' / '+[...document.querySelectorAll('button')].map(e=>e.ariaLabel||e.textContent).join('|')")+' '+e.message)}};
   const screen=async(page,mode)=>{assert.equal(await ev('page'),page);if(mode)assert.equal(await ev('labMode'),mode)};
   const back=async(pg,mode)=>{await click('Назад');await screen(pg,mode)};
   const url=pathToFileURL(path.resolve(file)).href;
   await p.goto(url);await click('Новая игра');await click(/Слот 1/);
   await p.locator('#view[data-page="home"]').waitFor();
   if(await ev("legacySaveKey==='lunar-shop:standard:v1'"))await click('Начать');
   if(await b('Пропустить обучение').isVisible())await click('Пропустить обучение');
   await screen('home');await click('Настройки');await screen('start');await click('Назад в игру');await screen('home');
   await click('Улучшения');await click('Сад');await click('Перейти в сад');await click('Улучшения');await back('garden');await back('upgrades');await back('home');
   await click('Рецепты');await click('Открыть инвентарь');await back('recipes');await back('home');
   await click('Открыть ЛАБОРАТОРИЯ');await click('К заказам');await back('lab');await back('home');
   // A closed/reopened save starts at Home; no stale navigation from the previous session.
   await click('Открыть ЛАБОРАТОРИЯ');await click('Все рецепты');await p.reload();await click('Продолжить');await p.locator('#view[data-page="home"]').waitFor();await screen('home');
   if(await b('Продолжить').isVisible())await click('Продолжить');
   await click('Улучшения');await back('home');assert.equal(await ev('routeTrail.length'),0);
   if(!file.includes('unlocked')){
    await click('Открыть ИНГРЕДИЕНТЫ');await click('Открыть Магазин');await click('К заказам');
    await click('К рецепту');await click('К заказам');await back('shop');await back('ingredients');await back('home');
   }
   // Late-game synthetic fixtures live only in this ephemeral context and are never saved.
   await ev("activeSlot=null;stock=0;tea=0;orders.splice(0,orders.length,{id:'tea',quantity:1,customer:'Первый'},{id:'tea',quantity:2,customer:'Второй'});orderSelected=0;render()");
   await click('Открыть ЗАКАЗЫ');await click(/^Второй ·/);await click('К рецепту');assert.equal(await ev('labOrder===orders[1]'),true);
   await click(/Вырастить в саду/);await click('Улучшения');await click('Котёл');await click('Перейти к котлу');await screen('lab','cauldron');
   await click('Открыть инвентарь');await back('lab','cauldron');await click('Все рецепты');await back('lab','cauldron');
   await back('upgrades');assert.equal(await ev('upgradeTab'),'cauldron');await back('garden');await back('lab','cauldron');
   assert.deepEqual(await ev('[labOrder===orders[1],labRecipe]'),[true,'tea']);await back('orders');assert.equal(await ev('orderSelected'),1);await back('home');
   await ev("upgradeLevels.supplier=0;completedOrders=72;Object.keys(potionData).forEach(id=>completedPotionOrders.add(id));fairProject.delivered=2;commissionIndex=ferryStart;for(const id of Object.keys(potionData))potionStock[id]=0;for(const id of Object.keys(groundStock))groundStock[id]=0;purchasedIngredients={};for(const id of Object.keys(cropStock))cropStock[id]=0;orders[1]={id:'lunar_essence',quantity:2,customer:'Второй'};orderSelected=1;render()");
   await click('Открыть ЗАКАЗЫ');await click('К кубу');await screen('lab','distillery');
   await click('Все рецепты');assert.equal(await ev('recipeTab'),'essences');await click('Открыть инвентарь');await back('recipes');await back('lab','distillery');
   await click(/К рецепту: Ночной взгляд/);await screen('lab','cauldron');await click(/Измельчить в ступке/);await screen('lab','mortar');
   const powder=await ev('requestedPowder');assert(powder>0);
   await click(/Купить в магазине/);await click('Открыть инвентарь');await back('shop');await back('lab','mortar');assert.equal(await ev('requestedPowder'),powder);
   await back('lab','cauldron');assert.equal(await ev('labRecipe'),'night');
   await click(/Вырастить в саду/);await back('lab','cauldron');await back('lab','distillery');
   assert.equal(await ev('distillRecipe'),'lunar_essence');await back('orders');assert.equal(await ev('orderSelected'),1);
   await click('К кубу');await click(/К рецепту: Ночной взгляд/);await click(/Вырастить в саду/);await click('Улучшения');await click('Котёл');await click('Перейти к котлу');
   await click('К заказам');assert.equal(await ev('orderSelected'),1);await back('home');
   // Repeated visits unwind step by step and never cycle automatically. Re-rendering adds no visits.
   await click('Улучшения');await click('Сад');
   for(let i=0;i<34;i++){await click('Перейти в сад');await click('Улучшения')}
   const depth=await ev('routeTrail.length');assert(depth<=64&&depth>2);
   await ev('for(let i=0;i<3;i++)render()');assert.equal(await ev('routeTrail.length'),depth);
   let count=0;while(await ev("page!=='home'")){assert(++count<=64);await click('Назад')}
   assert.equal(count,depth);assert.deepEqual(errors,[]);
   console.log('PASS '+file+' / navigation: settings, reopen, source order, repeated garden, nested equipment, book, inventory and shop');
  }finally{await c.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
