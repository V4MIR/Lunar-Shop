'use strict';
// Run in a folder containing all three prototypes and their original relative assets.
// Optional arguments: three alternative HTML filenames in standard, stocked, unlocked order.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const names=process.argv.slice(2);
const files=names.length?names:['prototype.html','prototype-stocked.html','prototype-unlocked.html'];
assert.equal(files.length,3);
const out=process.env.UX29_ARTIFACTS;
if(out)fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--mute-audio']});
 try{
 for(const [variant,file] of files.entries()){
  const width=variant===1?1920:1280;
  const c=await browser.newContext({offline:true,viewport:{width,height:width*9/16}});
  const p=await c.newPage(),errors=[];p.setDefaultTimeout(7500);
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('requestfailed',q=>{if(!/ERR_ABORTED/.test(q.failure()?.errorText))errors.push([q.url(),q.failure()])});
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  const btn=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first();
  const click=name=>btn(name).click();
  const text=()=>p.locator('#view').innerText();
  const snap=async label=>{
   if(!out)return;
   await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(x=>x.decode().catch(()=>{})))});
   await p.screenshot({path:path.join(out,'ux-'+variant+'-'+label+'.png')});
  };
  const checkBoxes=async label=>{
   const overflow=await p.evaluate(()=>[...view.querySelectorAll('.txt')].filter(e=>e.clientHeight>0&&
    (e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1)).map(e=>e.textContent));
   assert.deepEqual(overflow,[],file+' '+label+' text boxes');
  };
  const noSpoilers=async()=>{
   const exposed=await p.evaluate(()=>[view.innerText,...[...view.querySelectorAll('[title],[aria-label],[aria-description]')].map(e=>[e.title,e.getAttribute('aria-label'),e.getAttribute('aria-description')].join(' '))].join(' '));
   assert.doesNotMatch(exposed,/куб|перегон|ярмарк|ночной рейс|шкатулк|высшая алхимия|зеркальный цветок/i);
  };
  const visibleNotice=()=>p.waitForFunction(()=>currentNotice&&getComputedStyle(currentNotice).visibility==='visible'&&Number(getComputedStyle(currentNotice).opacity)>.98);
  const safeNotice=async()=>{
   await visibleNotice();
   const collisions=await p.evaluate(()=>{
    const r=currentNotice.getBoundingClientRect();
    const targets=[...view.querySelectorAll('button,.txt')].filter(e=>e.textContent!=='Заказы'&&!e.closest('.cover'));
    return targets.filter(e=>{
     const t=e.getBoundingClientRect();return t.width>0&&t.height>0&&t.left<r.right&&t.right>r.left&&t.top<r.bottom&&t.bottom>r.top;
    }).map(e=>e.textContent||e.getAttribute('aria-label'));
   });
   assert.deepEqual(collisions,[],file+' covered by notice');
  };
  await p.goto(pathToFileURL(path.resolve(file)).href);
  await click('Новая игра');await click(/^Слот 3/);await p.waitForFunction(()=>activeSlot&&!slotOpening);
  if(variant===0)await click('Начать');
  assert(await p.evaluate(async()=>{await document.fonts.ready;return [...document.fonts].some(f=>f.family.includes('Lora')&&f.status==='loaded')}));
  if(variant===0){
   await noSpoilers();await click('Открыть инвентарь');await noSpoilers();await snap('empty');
   assert.match(await text(),/нет ингредиентов/i);await click('Зелья');assert.match(await text(),/нет зелий/i);
   await click('Назад');await click('Пропустить обучение');
   await click('Открыть ЗАКАЗЫ');await noSpoilers();
   await click(/^Репутация:/);await noSpoilers();await p.keyboard.press('Escape');
   assert(await p.evaluate(()=>document.activeElement?.id==='reputation-plaque'));
   // Late unlocked fixture. Opening a dialog before the first frame must not consume a tip.
   await p.evaluate(()=>{
    completedOrders=9;legacyProgress=12;commissionIndex=commissions.filter(c=>c.gate!==null&&c.gate<=legacyProgress).length;for(const id of ['tea','sun','wind'])completedPotionOrders.add(id);
    orders=[];page='lab';labMode='mortar';render();dialog('Проверка',[['Закрыть']]);
   });
   await p.waitForTimeout(500);assert(!await p.evaluate(()=>discoveries.snapshot().taught.includes('mortar')));
   await p.keyboard.press('Escape');await p.waitForFunction(()=>discoveries.snapshot().taught.includes('mortar'));
   assert.match(await text(),/В ступке можно/);await noSpoilers();
   await p.evaluate(()=>{fairProject.delivered=2;commissionIndex=ferryStart;labMode='distillery';render()});
   await click('Все рецепты');await visibleNotice();assert.match(await text(),/Выберите эссенцию/);
   await p.waitForFunction(()=>discoveries.snapshot().taught.includes('book'));await snap('essence-guide');
  }
  if(variant===1){
   await click('Открыть ЗАКАЗЫ');await noSpoilers();
   // Two rewards arriving within the same frame used to be concatenated with every pending notice.
   await p.evaluate(()=>{
    const first='Новые рецепты · Капля солнца, Ловец снов';
    const second='Новые рецепты · Ветреный эликсир\nВ саду · Пружинный корень\nВ магазине · Перо ветра';
    completedOrders=5;legacyProgress=6;commissionIndex=0;completedPotionOrders.add('sun');orders=[];
    discoveries.init(null);
    discoveries.init({discoveries:{...discoveries.snapshot(),notices:[first,second]}});render();
   });
   await safeNotice();await snap('batch');assert.equal(await p.locator('.edge-notice').innerText(),'Новые рецепты · Капля солнца, Ловец снов');
   await click('Открыть инвентарь');assert.equal(await p.locator('.edge-notice').count(),0);
   await click('Выбрать: Камнецвет');await snap('stoneflower');await checkBoxes('stoneflower');
   await click('Выбрать: Жемчужина глубин');await checkBoxes('pearl');
   await click('Выбрать: Порошок камнецвета');await checkBoxes('powder');
   await click('Зелья');await click('Выбрать: Наследие луны');assert(await p.evaluate(()=>inventoryPage>0));await snap('inventory-bottom');
   await click('Назад');await safeNotice();assert.match(await p.locator('.edge-notice').innerText(),/Пружинный корень/);
   await p.waitForFunction(()=>!discoveries.snapshot().notices.length);
   await click('Назад');await click('Открыть ИНГРЕДИЕНТЫ');await click('Открыть Магазин');
   await safeNotice();await snap('shop');
   await p.evaluate(()=>{fairProject.delivered=2;commissionIndex=ferryStart;legacyProgress=30;completedPotionOrders.add('wind');completedPotionOrders.add('rainbow');afterFair.completed.add('orchard');orders=[];page='orders';render()});
   assert.match(await text(),/Помогите Савве/);assert.doesNotMatch(await text(),/Помогите Савве и Лее/);
   await click('После ярмарки');assert.match(await p.getByRole('dialog').innerText(),/Помогите Савве\./);await p.keyboard.press('Escape');
  }
  if(variant===2){
   await click('Открыть ЗАКАЗЫ');await click('После ярмарки');await click('Выбрать событие «Огни на переправе»');await click('Выполнить');
   await safeNotice();await snap('orders-four');
   await click('После ярмарки');assert.match(await p.getByRole('dialog').innerText(),/Помогите Лее\./);await p.keyboard.press('Escape');
   await click('Назад');await click('Рецепты');
   await click('Наследие луны');assert(await p.evaluate(()=>recipeScroll>0));await checkBoxes('legacy');await snap('book-bottom');
   await click('Бестелесность');await checkBoxes('ethereal');
   await click('Эссенции');await checkBoxes('essences');await click('Эссенция бережного сбора');await snap('essence-title');
  }
  assert.deepEqual(errors,[]);await c.close();console.log('PASS contextual hints, notifications, text and scrolling',file);
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
