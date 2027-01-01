const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const files=['prototype.html','prototype-stocked.html','prototype-unlocked.html'];
async function go(p,file){
  p.setDefaultTimeout(5000);
  await p.goto(pathToFileURL(path.resolve(file)).href);
}
const button=(p,name)=>p.getByRole('button',{name,exact:typeof name==='string'}).first();
const click=(p,name)=>button(p,name).click();
const ev=(p,expression)=>p.evaluate(expression);
async function newSlot(p,slot){
  await click(p,'Новая игра');await click(p,new RegExp('^Слот '+slot));
  await p.waitForFunction(n=>activeSlot?.number===n&&((typeof slotOpening==='undefined')||!slotOpening),slot);
  const standard=await ev(p,"legacySaveKey==='lunar-shop:standard:v1'");
  const expected=await ev(p,"legacySaveKey==='lunar-shop:unlocked:v1'?ferryStart:0");
  assert.deepEqual(await ev(p,'[commissionIndex,readSlot(activeSlot.number).saved.commissionIndex]'),[expected,expected]);
  if(standard){
    await button(p,'Начать').waitFor({state:'visible'});
    await click(p,'Начать');
    await button(p,'Пропустить обучение').waitFor({state:'visible'});
    assert.equal(await ev(p,"localStorage.getItem(activeSlot.key+':skip-guide')"),null,'new standard slot must start with tutorial enabled');
    await click(p,'Пропустить обучение');
    assert.equal(await ev(p,"localStorage.getItem(activeSlot.key+':skip-guide')"),'1');
  }else assert.equal(await button(p,'Начать').isVisible(),false,'nonstandard mode must not show introduction');
}
async function loadSlot(p,slot){
  await click(p,'Загрузить');const choose=button(p,new RegExp('^Слот '+slot));if(await choose.isEnabled())await choose.click();
  await p.waitForFunction(()=>typeof slotOpening==='undefined'||!slotOpening);
  if(await button(p,'Продолжить').isVisible() && await p.locator('.cover').count())await click(p,'Продолжить');
}
async function selectGarden(p){
  await click(p,'Открыть ИНГРЕДИЕНТЫ');await click(p,'Открыть Сад');
}
const skipMenu=async p=>{await p.reload();await p.waitForTimeout(100);}
const state=async p=>ev(p,'[page,activeSlot?.number || null,coins,stock,tea]');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  for(const file of files)for(const m of fs.readFileSync(file,'utf8').matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(m[1],{filename:file});
  // Different modes and slots are independent; check real page UI after a reload.
  const c=await browser.newContext({viewport:{width:1280,height:720}});
  const failures=[];
  c.on('page',p=>{
    p.on('pageerror',err=>failures.push([p.url(),err.message]));
    p.on('requestfailed',q=>{if(!/ERR_ABORTED/.test(q.failure()?.errorText))failures.push([q.url(),q.failure()])});
  });
  const a=await c.newPage(),b=await c.newPage(),d=await c.newPage(),e=await c.newPage();
  await go(a,files[0]);await newSlot(a,1);
  assert.deepEqual(await state(a),['home',1,15,0,0]);
  await go(b,files[1]);await newSlot(b,1);
  assert.deepEqual(await state(b),['home',1,999,99,99]);
  await go(d,files[2]);await newSlot(d,1);
  assert.deepEqual(await state(d),['home',1,999,99,99]);
  await go(e,files[0]);await newSlot(e,2);
  assert.deepEqual(await state(e),['home',2,15,0,0]);
  // One slot busy does not prevent independent modes and slots, including in-app settings.
  await click(a,'Настройки');
  const duplicate=await c.newPage();await go(duplicate,files[0]);
  await loadSlot(duplicate,1);
  assert.equal(await button(duplicate,'Открыть ИНГРЕДИЕНТЫ').isVisible(),false,'same active slot opened in another tab while owner in settings');
  assert.equal(await button(duplicate,'Начать').isVisible(),false,'blocked load shows intro');
  await click(a,'Назад в игру');
  // A busy slot must also be protected against delete/restart from the menu in another tab.
  await skipMenu(duplicate);await click(duplicate,'Загрузить');
  const del=button(duplicate,'Удалить сохранение из слота 1');
  if(await del.isEnabled()){
    await del.click();const confirm=button(duplicate,'Удалить');
    if(await confirm.isVisible()&&await confirm.isEnabled())await confirm.click();
  }
  await duplicate.waitForFunction(()=>typeof slotOpening==='undefined'||!slotOpening);
  assert.equal(await ev(a,'Boolean(localStorage.getItem(activeSlot.key))'),true,'active save deleted');
  await skipMenu(duplicate);await click(duplicate,'Новая игра');
  const reset=button(duplicate,/^Слот 1/);
  if(await reset.isEnabled()){
    await reset.click();const confirm=button(duplicate,'Начать заново');
    if(await confirm.isVisible()&&await confirm.isEnabled())await confirm.click();
  }
  await duplicate.waitForFunction(()=>typeof slotOpening==='undefined'||!slotOpening);
  assert.equal(await button(duplicate,'Открыть ИНГРЕДИЕНТЫ').isVisible(),false,'active save reset from other tab');
  assert.equal(await button(duplicate,'Начать').isVisible(),false,'blocked restart shows intro');
  assert.equal(await ev(a,"localStorage.getItem(activeSlot.key+':skip-guide')"),'1','blocked restart cleared original tutorial preference');
  // Original session can still modify and save, then relaunch after releasing the slot.
  await selectGarden(a);await click(a,'Посадить');await click(a,/^Мятнолист/);
  assert.equal(await ev(a,'beds[0].state'),'growing');
  await a.close();
  await skipMenu(duplicate);await loadSlot(duplicate,1);
  assert.equal(await ev(duplicate,'activeSlot?.number'),1,'normal close did not release slot');
  assert.equal(await ev(duplicate,'commissionIndex'),0,'another mode changed the standard slot commission');
  assert.equal(await ev(duplicate,'beds[0].plant'),'mintleaf','planting lost by inactive duplicate or close');
  assert.equal(await button(duplicate,'Начать').isVisible(),false,'ordinary continuation recreated intro');
  assert.equal(await button(duplicate,'Пропустить обучение').isVisible(),false,'skip choice lost after loading');
  assert.equal(await ev(duplicate,"localStorage.getItem(activeSlot.key+':skip-guide')"),'1');
  // Explicit restart of an unlocked saved slot clears only its guide preference, not the other slot.
  await click(duplicate,'В главное меню');
  await button(duplicate,'Новая игра').waitFor({state:'visible'});
  await click(duplicate,'Новая игра');await click(duplicate,/^Слот 1/);
  await click(duplicate,'Отмена');
  assert.equal(await ev(duplicate,"localStorage.getItem(legacySaveKey+':slot:1:skip-guide')"),'1','cancelled restart cleared tutorial preference');
  await click(duplicate,/^Слот 1/);await click(duplicate,'Начать заново');
  await duplicate.waitForFunction(()=>activeSlot?.number===1&&!slotOpening);
  assert.deepEqual(await ev(duplicate,'[commissionIndex,readSlot(1).saved.commissionIndex]'),[0,0]);
  await button(duplicate,'Начать').waitFor({state:'visible'});
  assert.equal(await ev(duplicate,"localStorage.getItem(activeSlot.key+':skip-guide')"),null,'confirmed restart failed to reset tutorial preference');
  assert.equal(await ev(e,"localStorage.getItem(activeSlot.key+':skip-guide')"),'1','restart of slot1 modified slot2 tutorial preference');
  await click(duplicate,'Начать');await button(duplicate,'Пропустить обучение').waitFor({state:'visible'});
  assert.deepEqual(await state(duplicate),['home',1,15,0,0]);
  console.log('PASS standard intro, blocked/cancelled restarts preserve skip, continuation skips, confirmed restart restores guide');
  assert.deepEqual(failures,[]);
  console.log('PASS concurrent modes, independent slots, same-slot load/delete/restart blocked, close unlocks');
  await c.close();
  // Independent smoke over early and unlocked catalogs; interaction with back and lock policy.
  for(const file of files)for(const width of [1280,1920]){
    const p=await browser.newPage({viewport:{width,height:width*9/16}});
    p.setDefaultTimeout(5000);const errors=[];
    p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',q=>{if(!/ERR_ABORTED/.test(q.failure()?.errorText))errors.push([q.url(),q.failure()])});
    try{
      const all=file.includes('unlocked');
      await go(p,file);await newSlot(p,1);
      await click(p,'Улучшения');
      assert.equal(await button(p,'Ступка').isVisible(),all);
      assert.equal(await button(p,'Прочная ступка').count(),0);
      assert.doesNotMatch(await p.locator('body').innerText(),/Мятнолист.{0,30}\\nДругие растения/);
      if(!all && await button(p,'Торговля').isVisible()){
        await click(p,'Торговля');
        if(await button(p,'Постоянный поставщик').isVisible()){
          await click(p,'Постоянный поставщик');
          assert.equal(await button(p,'Купить').isVisible() && await button(p,'Купить').isEnabled(),false,'supplier buy before shop unlock');
        }
      }
      await click(p,'Назад');await click(p,'Рецепты');
      assert.equal(await button(p,'Эссенции').isVisible(),all);
      const text=await p.locator('body').innerText();
      if(!all)assert.doesNotMatch(text,/Высшая алхимия|Защита и восстановление/);
      else assert.match(text,/Высшая алхимия/);
      await click(p,'Назад');
      if(!all){
        await click(p,'Открыть ИНГРЕДИЕНТЫ');await click(p,'Открыть Магазин');
        await click(p,'К заказам');assert.equal(await ev(p,'page'),'orders');
        await click(p,'Назад');assert.equal(await ev(p,'page'),'shop','shop order navigation return');
      }
      assert.equal(await ev(p,"document.fonts.check('20px Lora')"),true);
      assert.deepEqual(errors,[]);
      console.log('PASS catalog and navigation',file,width);
    }finally{await p.close()}
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
