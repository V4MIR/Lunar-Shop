'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),{pathToFileURL}=require('node:url');
(async()=>{
 const root=path.resolve(process.argv[2]||'.'),b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--mute-audio']});
 try{for(const file of ['prototype.html','prototype-stocked.html','prototype-unlocked.html']){
  const c=await b.newContext({viewport:{width:1280,height:720}}),p=await c.newPage(),errors=[];
  p.setDefaultTimeout(4500);p.on('pageerror',err=>errors.push(String(err)));
  const url=pathToFileURL(path.join(root,file)).href, click=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first().click();
  if(process.env.MODAL_TEST_PREVIEW)await p.route(url,r=>r.fulfill({contentType:'text/html; charset=utf-8',body:fs.readFileSync(path.join(process.env.MODAL_TEST_PREVIEW,file))}));
  // Register game timers on the virtual clock and pause only after completing normal menu navigation.
  await p.clock.install();await p.goto(url);await click('Новая игра');await click(/^Слот 1/);await p.waitForFunction(()=>activeSlot&&!slotOpening);
  if(file==='prototype.html'){await click('Начать');await click('Пропустить обучение')}
  await p.evaluate(()=>{stock=20;upgradeLevels.queue=1;brewAutomation=false;scheduleBrew('tea',1);scheduleBrew('tea',1);saveGame();page='lab';render()});
  await click('Открыть очередь котла');await p.clock.pauseAt(new Date((await p.evaluate(()=>Date.now()))+400));
  assert.equal(await p.getByRole('button',{name:'Запустить следующую'}).count(),0);
  // A deadline between two UI ticks. Let the real event listener, NOT the interval, process it.
  await p.evaluate(()=>{brewEnd=Date.now()-1;lastProductionWall=Date.now();lastProductionMonotonic=Math.floor(performance.now())});
  await p.keyboard.press('Tab');assert.deepEqual(await p.evaluate(()=>[boiling,brewQueue.length]),[false,1]);
  await p.clock.runFor(250);assert.equal(await p.locator('.queue-batch-active').count(),0);
  assert.equal(await p.getByRole('button',{name:'Запустить следующую'}).count(),1);
  await click('Запустить следующую');assert.deepEqual(await p.evaluate(()=>[boiling,brewQueue.length]),[true,0]);
  await click('Готово');
  // Same boundary when an autoc collected brew supplies an open mirror picker.
  const sample=await p.evaluate(()=>{
   fairProject.delivered=2;commissionIndex=ferryStart;afterFair.completed.add('orchard');upgradeLevels.brew_collect=1;
   const bed=beds[0];Object.assign(bed,{state:'empty'});delete bed.plant;delete bed.sample;
   const id=[...mirrorSamples()][0];potionStock[id]=0;startBrew({recipe:id,quantity:1});saveGame();
   page='garden';render();return [id,potionData[id].name];
  });
  await click('Посадить');await click('Зеркальный цветок');
  const option=p.locator('.mirror-picker .plant-option').filter({hasText:sample[1]}).first();
  assert(await option.isDisabled());await p.evaluate(()=>{brewEnd=Date.now()-1;lastProductionWall=Date.now();lastProductionMonotonic=Math.floor(performance.now())});
  await p.keyboard.press('Tab');assert.equal(await p.evaluate(id=>potionCount(id),sample[0]),1);
  await p.clock.runFor(250);assert(await option.isEnabled());assert((await option.innerText()).includes('Зелий 1'));
  assert.deepEqual(errors,[]);console.log('PASS input and timer boundary: queue manual start and mirror picker',file);
  await c.close();
 }}finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
