'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const files=process.argv.slice(2);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
 for(const file of files.length?files:['prototype.html','prototype-stocked.html','prototype-unlocked.html']){
  for(const [,js] of fs.readFileSync(file,'utf8').matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new Function(js);
  const c=await browser.newContext({viewport:{width:1280,height:720}});
  const p=await c.newPage(),errors=[];
  p.setDefaultTimeout(5000);
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('requestfailed',q=>{if(!/ERR_ABORTED/.test(q.failure()?.errorText))errors.push([q.url(),q.failure()])});
  await p.clock.install();await p.goto(pathToFileURL(path.resolve(file)).href);
  const btn=n=>p.getByRole('button',{name:n,exact:typeof n==='string'}).first();
  const click=n=>btn(n).click();
  const ev=s=>p.evaluate(s);
  await click('Новая игра');await click(/Слот 1/);await p.waitForFunction(()=>activeSlot&&!slotOpening);
  if(await btn('Начать').isVisible())await click('Начать');
  if(await btn('Пропустить обучение').isVisible())await click('Пропустить обучение');
  const unlocked=file.includes('unlocked');
  const groupLabels=()=>p.locator('.recipe-scroll .txt').allTextContents();
  async function stage(rep,done){
   await p.evaluate(({rep,done})=>{
    completedOrders=Math.min(rep,introOrderCount);legacyProgress=rep;
    completedPotionOrders.clear();for(const id of done)completedPotionOrders.add(id);
    commissionIndex=commissions.filter(c=>c.gate!==null&&c.gate<=earnedProgress()).length;
    if(!validSlotState(slotSnapshot(Date.now())))throw Error('Invalid progression fixture at '+rep);
    render();
   },{rep,done});
  }
  await ev("page='home';render()");
  await click('Улучшения');
  assert.equal(await btn('Ступка').count(),unlocked?1:0);
  await click('Торговля');
  assert.equal(await btn('Оптовая закупка').count(),unlocked?1:0);
  assert.equal(await btn('Постоянный поставщик').count(),unlocked?1:0);
  if(!unlocked)assert((await p.locator('#view').innerText()).includes('после открытия магазина'));
  await click('Назад');
  await click('Рецепты');
  let groups=await groupLabels();
  assert(groups.includes('Базовая алхимия'));
  assert.equal(groups.includes('Высшая алхимия'),unlocked);
  assert.equal(groups.includes('Движение'),unlocked);
  assert.equal(groups.includes('Разум и чувства'),unlocked);
  if(!unlocked)assert(!groups.includes('???'));
  await click('Назад');
  if(!unlocked){
   await click('Открыть ИНГРЕДИЕНТЫ');await click('Открыть Сад');await click('Посадить');
   const hidden=p.locator('.garden-plant-menu button.plant-option:disabled img');
   assert(await hidden.count()>1);
   const attrs=await hidden.evaluateAll(img=>img.map(i=>({src:i.getAttribute('src'),drag:i.draggable,pe:getComputedStyle(i).pointerEvents})));
   assert(attrs.every(i=>i.src.startsWith('data:image/svg+xml,')&&i.src===attrs[0].src&&!i.drag&&i.pe==='none'));
   await p.evaluate(async()=>{for(const image of document.querySelectorAll('.garden-plant-menu img'))await image.decode()});
   await click('Отмена');await click('Назад');await click('Открыть Магазин');
   await click('Закрытый товар 4');
   const txt=await p.locator('#view').innerText();
   assert(txt.includes('Сначала: Сдать заказы на мятный чай'));
   assert(txt.includes('Дальнейшие условия откроются позже'));
   assert.equal(await ev("[...document.querySelectorAll('#view img')].some(i=>/memory_sand|moon_dew|deep_pearl|amber_resin|frost_salt|prismatic_crystal|wind_feather/.test(i.src))"),false);
   await ev("page='home';render()");
   // At each normal effective threshold inspect exact groups, toolbar and neutral previews.
   await stage(4,[]);
   await click('Рецепты');
   groups=await groupLabels();assert(groups.includes('Разум и чувства'));assert(!groups.includes('Движение'));
   // Exactly one anonymous card in visible mind group, not all future cards.
   assert.equal(groups.filter(v=>v==='???').length,1);
   await click('Назад');
   await stage(6,['sun']);await click('Улучшения');
   assert.equal(await btn('Ступка').count(),0);
   await click('Торговля');assert.equal(await btn('Оптовая закупка').count(),1);assert.equal(await btn('Постоянный поставщик').count(),1);
   await click('Назад');
   await click('Открыть ЛАБОРАТОРИЯ');assert.equal(await btn('Ступка').count(),0);await btn(/выбрать зелье/i).click().catch(()=>p.locator('#lab-option-picker').click());
   const picker=await p.locator('.recipe-picker').innerText();assert(picker.includes('Движение'));assert(!picker.includes('Высшая алхимия'));
   await click('Отмена');
   await ev("page='home';render()");
   // Enough reputation without mandatory movement deliverable is capped below 12.
   await stage(12,['sun']);
   await click('Улучшения');assert.equal(await btn('Ступка').count(),0);await click('Назад');
   await stage(12,['sun','wind']);
   await click('Улучшения');assert.equal(await btn('Ступка').count(),1);
   await click('Ступка');assert.equal(await btn('Прочная ступка').count(),1);
   await click('Назад');await click('Открыть ЛАБОРАТОРИЯ');assert.equal(await btn('Ступка').count(),1);
  }
  // Book and picker scrollbar thumbs respond to real pointer drag where overflow exists.
  await ev("page='home';render()");await click('Рецепты');
  const sc=p.locator('.recipe-scroll'),thumb=p.locator('.recipe-scroll-thumb');
  const before=await sc.evaluate(el=>el.scrollTop), box=await thumb.boundingBox();
  assert(box);await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width/2,box.y+box.height/2+90,{steps:5});await p.mouse.up();
  assert((await sc.evaluate(el=>el.scrollTop))>before);
  await click('Назад');await click('Открыть ЛАБОРАТОРИЯ');
  await ev("labMode='cauldron';labRecipe='tea';render()");
  await p.locator('#lab-option-picker').click();
  const list=p.locator('.recipe-picker-list'),modalThumb=p.locator('.recipe-picker .recipe-scroll-thumb');
  const prior=await list.evaluate(el=>el.scrollTop),mbox=await modalThumb.boundingBox();assert(mbox);
  await p.mouse.move(mbox.x+mbox.width/2,mbox.y+mbox.height/2);await p.mouse.down();await p.mouse.move(mbox.x+mbox.width/2,mbox.y+mbox.height/2+90,{steps:5});await p.mouse.up();
  assert((await list.evaluate(el=>el.scrollTop))>prior);
  await click('Отмена');
  if(!unlocked){
   // Defensive catalog direct render: even on a forced closed essence tab no hidden PNGs or names leak.
   await ev("view.innerHTML='';drawTarget=view;renderEssenceCatalog()");
   assert(await ev("[...view.querySelectorAll('img')].some(i=>i.src.startsWith('data:image/svg+xml,'))"));
   assert.equal(await ev("[...view.querySelectorAll('img')].some(i=>decodeURIComponent(i.src).includes('/Эссенции/'))"),false);
  }
  assert.deepEqual(errors,[]);
  await c.close();
  console.log('PASS spoiler/regression',file);
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
