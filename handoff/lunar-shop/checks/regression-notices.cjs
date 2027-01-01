'use strict';
// Run from handoff/lunar-shop: node checks/wave2_regression_notices.cjs
// Each case gets fresh in-memory browser storage. No user browser, game slot or system sound is touched.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const override=process.env.WAVE2_NOTICES_OVERRIDE,base=process.cwd();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--mute-audio']});
 try{
 for(const file of process.argv.slice(2).length?process.argv.slice(2):['prototype.html','prototype-stocked.html','prototype-unlocked.html']){
  const ctx=await browser.newContext({viewport:{width:1280,height:720}});
  const root='http://localhost:34691/',errors=[];
  await ctx.route(root+'**',async r=>{
   const full=decodeURIComponent(new URL(r.request().url()).pathname).slice(1);
   const name=path.resolve(base,full);if(!name.startsWith(base+path.sep))return r.abort();
   const alt=override&&['tutorial.js','sound.js',file].includes(full)?path.resolve(override,full):name;
   try{await r.fulfill({path:alt})}catch{await r.abort().catch(()=>{})}
  });
  const newPage=async()=>{const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));p.setDefaultTimeout(5000);await p.goto(root+file);return p};
  const p=await newPage();
  const button=n=>p.getByRole('button',{name:n,exact:typeof n==='string'}).first();
  const click=n=>button(n).click();
  await click('Новая игра');await click(/Слот 1/);
  await p.waitForFunction(()=>activeSlot&&page==='home');
  if(await button('Начать').isVisible())await click('Начать');
  if(await button('Пропустить обучение').isVisible())await click('Пропустить обучение');
  const unlocked=file.includes('unlocked');
  if(!unlocked){
   await p.evaluate(()=>{
    completedOrders=12;legacyProgress=0;reputationBase=4;completedPotionOrders.clear();
    for(const id of ['sun','dream','wind','rainbow','echo','forest','spring','cat'])completedPotionOrders.add(id);
    fairProject.route=null;fairProject.delivered=0;
    commissionIndex=commissions.filter(c=>c.gate!==null&&c.gate<=earnedProgress()).length;
    page='orders';ensureOrders();
    const order={id:'night',quantity:1,customer:'Тест'};orders[2]=order;orderSelected=2;
    Object.assign(potionStock,{night:4,rainbow:2,cat:2});
    pendingRecipeUnlocks.clear();discoveries.init(null);closeNotice();render();
   });
   assert.equal(await p.evaluate(()=>orderProgress()),20);
   await click('Выполнить');
   assert.deepEqual(await p.evaluate(()=>[reputation(),orderProgress(),orders[1].commission]),[22,21,'pageant']);
   assert.equal(await p.locator('.quest-invite').count(),0);
   await click('Поручение «Театр теней»');
   await click('Выполнить');await p.locator('.quest-invite').waitFor();
   assert.equal(await p.evaluate(()=>orderProgress()),22);
   assert.equal(await p.locator('.edge-notice:visible').count(),0);
   assert.match(await p.evaluate(()=>discoveries.snapshot().notices.join(' ')),/Зимнее тепло/i);
   assert.match(await p.evaluate(()=>discoveries.snapshot().notices.join(' ')),/Морозная соль/i);
   if(file.includes('stocked')){
    await click('К ярмарке');await p.locator('.fair-dialog').waitFor();assert.equal(await p.locator('.edge-notice:visible').count(),0);
    await p.keyboard.press('Escape');
   }else await click('Позже');
   const toast=p.locator('.edge-notice');await toast.waitFor();
   const message=await toast.innerText();assert.equal(message.split(/Зимнее тепло/i).length,2);assert.equal(message.split(/Морозная соль/i).length,2);
   await p.waitForFunction(()=>discoveries.snapshot().notices.length===0);
   await p.evaluate(()=>{closeNotice();render();render()});
   assert.equal(await p.locator('.quest-invite,.edge-notice').count(),0);
   const ds=await p.evaluate(()=>discoveries.snapshot());assert(ds.taught.includes('fair'));assert.deepEqual(ds.notices,[]);
   await p.evaluate(()=>{
    legacyProgress=24;orderSelected=0;ensureOrders();render();
    notice('Открыты новые рецепты\nМорозная соль\nЗимнее тепло\nКаменная кожа');
   });
   const job=button('Поручение «Через перевал»');
   assert(await job.isVisible());
   assert(await p.locator('.edge-notice.order-header-notice').isVisible());
   await job.click();
   assert.equal(await job.count(),0);
   assert.match(await p.locator('body').innerText(),/Собрано флаконов|Набор готов/);
   assert.equal(await p.evaluate(()=>discoveries.snapshot().unread.includes('quest/job-pass')),false);
   await click('Лунная ярмарка');await click('Выбрать маршрут «Тёплый прилавок»');
   assert.deepEqual(await p.evaluate(()=>[orders[1].goal,commissionIndex,unlockHint(24)]),['fair',8,'Сначала сдайте первый набор ярмарки.']);
   await p.evaluate(()=>{closeNotice();Object.assign(potionStock,{sun:1,winter_warmth:1});render()});
   await click('Выполнить');
   assert.deepEqual(await p.evaluate(()=>[orders[1].commission,commissionIndex,fairProject.delivered]),['pass',8,1]);
   await p.evaluate(()=>{closeNotice()});
  }
  // An old slot with the orchard reward but no guidance and a freshly unlocked preset must both teach in the picker.
  await p.evaluate(()=>{
   if(!mirrorUnlocked()){
    fairProject.delivered=2;commissionIndex=ferryStart;afterFair.completed.add('orchard');
    orders=[];orderSelected=0;ensureOrders();
   }
   page='garden';render();
  });
  await p.evaluate(()=>{
   const former=discoveries.snapshot();delete former.mirrorHelpSeen;former.taught.push('mirror');
   discoveries.init({discoveries:former});plantMenu(beds[0]);view.querySelector('.plant-cancel').click();
  });
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.equal(await p.evaluate(()=>discoveries.snapshot().taught.includes('mirror')),false);
  await click('Посадить');
  const help=p.locator('.garden-plant-menu .mirror-help');await help.waitFor();
  assert.match(await help.innerText(),/один флакон/);
  assert(await help.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))}));
  await p.waitForFunction(()=>discoveries.snapshot().taught.includes('mirror'));
  await click('Отмена');await click('Посадить');assert.equal(await help.count(),0);await p.keyboard.press('Escape');
  // A new generic notice covered by a dialog must not expire invisibly.
  await p.evaluate(()=>{dialog('Проверка',[['Закрыть']]);notice('Сообщение под диалогом')});
  assert.equal(await p.evaluate(()=>noticeTimer),null);
  await p.keyboard.press('Escape');await p.locator('.edge-notice').waitFor();
  assert.equal(await p.locator('.edge-notice').innerText(),'Сообщение под диалогом');
  assert(await p.evaluate(()=>noticeTimer!==null));
  // The actual orchard reward also teaches; while covered, the visible picker remains a fallback.
  await p.evaluate(()=>{
   const former=discoveries.snapshot();former.mirrorHelpSeen=false;discoveries.init({discoveries:former});
   dialog('Проверка',[['Закрыть']]);notice('Лея дарит вам зеркальный цветок. '+discoveries.mirrorTip());
   discoveries.trackMirrorNotice(currentNotice);
  });
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.equal(await p.evaluate(()=>discoveries.snapshot().taught.includes('mirror')),false);
  await p.keyboard.press('Escape');await p.waitForFunction(()=>discoveries.snapshot().taught.includes('mirror'));
 await p.evaluate(()=>closeNotice());
  await p.evaluate(()=>{page='start';startScreen='settings';render()});
  const q=await newPage();await q.getByRole('button',{name:'Настройки'}).click();
  const key='lunar-shop:sound:v1';
  const slide=(page,k,n)=>page.locator('[data-sound-pref="'+k+'"]').evaluate((el,val)=>{el.value=val;el.dispatchEvent(new Event('input',{bubbles:true}))},n);
  const expectVal=(page,k,n)=>page.waitForFunction(([k,n])=>{const s=document.querySelector('[data-sound-pref="'+k+'"]');return s&&s.valueAsNumber===n&&s.nextElementSibling.textContent===String(n)},[k,n]);
  await slide(q,'master',0);await expectVal(p,'master',0);await slide(p,'fx',44);await expectVal(q,'fx',44);await expectVal(q,'master',0);
  await Promise.all([slide(p,'fx',21),slide(q,'music',11)]);
  for(const tab of [p,q]){await expectVal(tab,'master',0);await expectVal(tab,'fx',21);await expectVal(tab,'music',11)}
  await q.reload();await q.getByRole('button',{name:'Настройки'}).click();
  for(const [k,n] of Object.entries({master:0,fx:21,music:11}))await expectVal(q,k,n);
  assert.deepEqual(errors,[]);await ctx.close();console.log('PASS discovery/modal/sound:',file);
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
