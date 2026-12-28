const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const files=fs.readdirSync('.').filter(f=>/^prototype(?:-stocked|-unlocked)?\.html$/.test(f));
assert.equal(files.length,3);
for(const f of files)for(const m of fs.readFileSync(f,'utf8').matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(m[1],{filename:f});
(async()=>{
 const browser=await chromium.launch({executablePath:(process.env.CHROME_PATH || undefined)});
 try{
 for(const f of files)for(const w of (f.includes('unlocked')?[1280,1920]:[1280])){
  const all=f.includes('unlocked'),std=f==='prototype.html',errors=[];
  const c=await browser.newContext({viewport:{width:w,height:w*9/16}});
  const p=await c.newPage();p.setDefaultTimeout(4500);
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  p.on('requestfailed',q=>{if(!/ERR_ABORTED/.test(q.failure()?.errorText))errors.push([q.url(),q.failure()])});
  const label=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first();
  const click=name=>label(name).click();
  const shot=async tag=>{await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(x=>x.decode().catch(()=>{})))});await Promise.resolve({path:'tmp/final-review/garden-mirror-'+tag+'-'+w+'.png'})};
  const go=async()=>{await click('Открыть ИНГРЕДИЕНТЫ');await click('Открыть Сад')};
  const advance=ms=>p.clock.fastForward(ms);
  const back=async()=>{await click('Назад');await click('Назад')};
  const flower='Зеркальный цветок';
  const inspect=()=>p.evaluate(()=>[beds[0].state,beds[0].sample||'',potionCount('spring'),mirrorCount('spring'),potionCount('night'),mirrorCount('night')]);
  const check=async expected=>assert.deepEqual(await inspect(),expected);
  const restore=async ms=>{await p.reload();if(ms)await advance(ms);await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening)};
  const confirm=name=>p.locator('.confirm-dialog').getByRole('button',{name,exact:true}).click();
  try{
   await p.clock.install();await p.goto(pathToFileURL(f).href);
   await click('Новая игра');await click(/^Слот 3/);await p.waitForFunction(()=>activeSlot&&!slotOpening);
   if(std)await click('Начать');
   await go();await click('Посадить');
   assert.equal(await label(flower).count(),Number(all));
   if(!all){
    await click(/^Мятнолист/);await click(/^Отмена посадки/);await confirm('Освободить');
    assert.equal(await p.evaluate(()=>beds[0].state),'empty');
    await click('Посадить');await click(/^Мятнолист/);await advance(20200);
    await click(/^Собрать и посадить снова/);
    assert.deepEqual(await p.evaluate(()=>[beds[0].state,stock]),['growing',std?3:102]);
    if(!std){
     await advance(1300);
     await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem(activeSlot.key));s.afterFair={route:'orchard',done:true,boost:{bed:0,remaining:2}};s.potionStock.dream=0;s.potionStock.night=1;delete s.mirrorStock;localStorage.setItem(activeSlot.key,JSON.stringify(s))});
     await restore();await go();await advance(20200);await click(/^Собрать и посадить снова/);
     assert.deepEqual(await p.evaluate(()=>[stock,afterFair.boost?.remaining]),[108,1]);
     await advance(20200);await click('Собрать Мятнолист');
     assert.deepEqual(await p.evaluate(()=>[stock,afterFair.boost]),[114,null]);
     await click('Посадить');await click(flower);assert(await label(/^Ловец снов/).isDisabled());
     await click(/^Ночной взгляд/);await confirm('Посадить');
     await check(['growing','night',99,0,0,0]);await advance(16000);
     await restore(12000);await check(['growing','night',99,0,0,0]);
     assert(await p.evaluate(()=>Math.abs(beds[0].end-Date.now()-17000)<3500));
     await go();await advance(17500);await click('Собрать копию');
     await check(['growing','night',99,0,0,1]);
    }
   }else{
    await shot('plant');await click(flower);await shot('samples');
    assert.equal(await p.locator('.mirror-picker button.plant-option').count(),11);
    await click(/^Пружинный эликсир/);await shot('confirm');await confirm('Отмена');
    await check(['empty','',99,0,99,0]);
    await click(/^Пружинный эликсир/);await confirm('Посадить');
    await check(['growing','spring',98,0,99,0]);
    assert.equal(await p.evaluate(()=>beds[0].duration),45000);
    await click('Посадить');assert(await label(flower).isDisabled());
    await click(/^Мятнолист/);
    for(const crop of [/^Камнецвет/,/^Туманная ягода/,/^Солнцецвет/,/^Лунная лаванда/]){await click('Посадить');await click(crop)}
    await advance(15300);await shot('growing');await back();await advance(30500);await shot('home');
    await check(['ready','spring',98,0,99,0]);
    await go();await shot('ready');await click('Собрать всё');await check(['growing','spring',98,1,99,0]);
    await advance(45200);await click('Собрать копию');await check(['growing','spring',98,2,99,0]);
    await label('Сменить образец').press('Enter');assert(await label(/^Пружинный эликсир/).isDisabled());
    await click(/^Ночной взгляд/);await confirm('Отмена');await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Сменить образец');
    await check(['growing','spring',98,2,99,0]);
    await click('Сменить образец');await click(/^Ночной взгляд/);await confirm('Сменить');
    await check(['growing','night',98,2,98,0]);
    await click('Автоматизация');await shot('auto');
    await p.getByRole('switch',{name:/Автосбор/}).check();await click('Готово');
    await click('Сменить образец');
    assert.match(await label(/^Ночной взгляд/).innerText(),/Копий 0/);
    await advance(45100);await check(['growing','night',98,2,98,1]);
    assert.match(await label(/^Ночной взгляд/).innerText(),/Копий 1/);
    await shot('change');await p.keyboard.press('Escape');
    await restore(46000);await check(['growing','night',98,2,98,2]);await shot('offline');
    assert((await p.locator('.dialog').innerText()).includes('Копий для куба собрано: 1'));
    await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);await restore(3*60*60*1000);await check(['ready','night',98,2,98,3]);
    await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);await restore();await check(['ready','night',98,2,98,3]);
    await go();await click('Собрать копию');await check(['growing','night',98,2,98,4]);
    await click('Освободить грядку');await confirm('Отмена');await check(['growing','night',98,2,98,4]);
    await click('Освободить грядку');await confirm('Освободить');await check(['empty','',98,2,98,4]);
    await click('Посадить');await click(flower);await shot('copies');await click(/^Ночной взгляд/);await confirm('Посадить');
    await check(['growing','night',98,2,97,4]);
   }
   assert(await p.evaluate(()=>document.fonts.check('20px Lora')));
   assert.deepEqual(errors,[]);console.log('PASS',f,w);
  }catch(e){console.error(errors,await p.locator('body').innerText(),await inspect().catch(()=>{}));await shot('failed');throw e}
  finally{await c.close()}
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
