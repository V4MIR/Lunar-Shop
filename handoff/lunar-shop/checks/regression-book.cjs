'use strict';
// node checks/regression-book.cjs   (from handoff/lunar-shop)
const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--mute-audio']});
 try{
  for(const name of ['prototype.html','prototype-stocked.html','prototype-unlocked.html']){
   const context=await browser.newContext({viewport:{width:1280,height:720},offline:true});
   const p=await context.newPage(),errors=[];p.setDefaultTimeout(7500);
   p.on('pageerror',e=>errors.push(String(e)));
   if(process.env.LUNAR_TUTORIAL_OVERRIDE)await p.route('**/tutorial.js',r=>r.fulfill({path:process.env.LUNAR_TUTORIAL_OVERRIDE,contentType:'text/javascript'}));
   const click=label=>p.getByRole('button',{name:label,exact:typeof label==='string'}).first().click();
   await p.goto(pathToFileURL(path.resolve(name)).href);
   await click('Новая игра');await click(/Слот 1/);await p.waitForFunction(()=>activeSlot&&!slotOpening);
   for(const name of ['Начать','Пропустить обучение'])if(await p.getByRole('button',{name,exact:true}).isVisible())await click(name);
   const getSeen=()=>p.evaluate(()=>discoveries.snapshot().taught.includes('book'));
   // Do not count a tip covered before its first frame as shown.
   await p.evaluate(()=>{page='recipes';render();dialog('Проверка',[['Закрыть']]);});
   assert.equal(await getSeen(),false);
   assert.equal(await p.locator('.edge-notice[data-book-help]:visible').count(),0);
   await p.keyboard.press('Escape');
   const toast=p.locator('.edge-notice[data-book-help]');
   if(name.includes('unlocked')){
    assert.equal(await toast.count(),0);assert.equal(await getSeen(),false);
   }else{
    await toast.waitFor();await p.waitForFunction(()=>discoveries.snapshot().taught.includes('book'));
    assert.equal(await toast.innerText(),'Выберите зелье, чтобы посмотреть его состав. Точка отмечает новый рецепт.');
    assert(await p.evaluate(()=>JSON.parse(localStorage.getItem(activeSlot.key)).discoveries.taught.includes('book')));
    await click('Назад');await click('Рецепты');assert.equal(await toast.count(),0);
    await p.reload();await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);await click('Рецепты');
    assert(await getSeen());assert.equal(await toast.count(),0);
    // A completed story predating this hint does not start onboarding again.
    await p.evaluate(()=>{const s=discoveries.snapshot();s.taught=s.taught.filter(k=>k!=='book');discoveries.init({discoveries:s});fairProject.delivered=2;commissionIndex=commissions.length;afterFair.master=true;render()});
    assert.equal(await toast.count(),0);
   }
   assert.deepEqual(errors,[]);await context.close();console.log('PASS book discovery:',name);
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
