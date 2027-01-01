'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),{pathToFileURL}=require('node:url');
(async()=>{
 const root=path.resolve(process.argv[2]||'.');
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--mute-audio']});
 try{for(const file of ['prototype.html','prototype-stocked.html','prototype-unlocked.html']){
  const c=await b.newContext({viewport:{width:1280,height:720}}),p=await c.newPage(),errors=[];
  p.setDefaultTimeout(5000);p.on('pageerror',err=>errors.push(String(err)));
  const url=pathToFileURL(path.join(root,file)).href;
  if(process.env.MODAL_TEST_PREVIEW)await p.route(url,r=>r.fulfill({contentType:'text/html; charset=utf-8',body:fs.readFileSync(path.join(process.env.MODAL_TEST_PREVIEW,file))}));
  const click=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first().click();
  const top=()=>p.locator('.cover').last();
  const focused=()=>p.evaluate(()=>[...view.querySelectorAll('.cover')].at(-1)?.contains(document.activeElement)||false);
  await p.goto(url);await click('Новая игра');await click(/^Слот 1/);await p.waitForFunction(()=>activeSlot&&!slotOpening);
  if(file==='prototype.html'){await click('Начать');await click('Пропустить обучение')}
  await click('Рецепты');await click(/^Репутация:/);
  await p.mouse.click(15,100);await p.keyboard.press('Shift+Tab');
  assert(await focused(),file+' Shift+Tab escaped after backdrop click');
  // Simulate ordinary focus loss when a dynamic control disappears; Escape belongs to the topmost dialog regardless.
  await p.evaluate(()=>document.activeElement.blur());await p.keyboard.press('Escape');
  assert.equal(await p.locator('.cover').count(),0);
  assert.equal(await p.evaluate(()=>page),'recipes');
  assert.match(await p.evaluate(()=>document.activeElement.getAttribute('aria-label')||''),/^Репутация:/);
  await click('Назад');
  // Reachable post-orchard state with one bottle available as a sample; use the real garden UI thereafter.
  await p.evaluate(()=>{
   fairProject.delivered=2;commissionIndex=ferryStart;afterFair.completed.add('orchard');const bed=beds[0];
   Object.assign(bed,{state:'empty'});delete bed.plant;delete bed.sample;
   const sample=[...mirrorSamples()][0];potionStock[sample]=2;notice('Проверка уведомления');saveGame();render();
  });
  await click('Открыть ИНГРЕДИЕНТЫ');await click('Открыть Сад');await click('Посадить');
  await click('Зеркальный цветок');
  const firstOption=top().locator('.plant-option:enabled').first();
  const sample=await p.evaluate(()=>[...mirrorSamples()][0]);
  const name=await p.evaluate(id=>potionData[id].name,sample);
  await top().locator('.plant-option:enabled').filter({hasText:name}).first().click();
  assert.equal(await p.locator('.cover').count(),2);
  // A real click on the backdrop and either tab direction cannot activate a peer or underlying form.
  await p.mouse.click(10,110);
  for(const key of ['Shift+Tab','Tab','Tab','Shift+Tab']){await p.keyboard.press(key);assert(await focused(),file+' '+key)}
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.cover').count(),1);assert(await focused());assert(await firstOption.isEnabled());
  assert.equal(await p.evaluate(id=>potionCount(id),sample),2);
  await top().locator('.plant-option:enabled').filter({hasText:name}).first().click();
  await top().getByRole('button',{name:'Посадить',exact:true}).click();
  assert.equal(await p.locator('.cover').count(),0);
  assert.deepEqual(await p.evaluate(id=>[page,beds[0].sample,potionCount(id),view.querySelectorAll('[inert]').length],sample),['garden',sample,1,0]);
  await click('Назад');await click('Назад');await click('Рецепты');
  assert.equal(await p.evaluate(()=>page),'recipes');assert.deepEqual(errors,[]);
  console.log('PASS modal backdrop, keyboard wrap, body Escape, inner cancel/commit, focus restore:',file);
  await c.close();
 }}finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
