'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const files=['prototype.html','prototype-stocked.html','prototype-unlocked.html'];
const seeds=(process.env.FUZZ_SEEDS||'1,37,421').split(',').map(Number);
const steps=Number(process.env.FUZZ_STEPS||180);
function random(seed){let state=seed>>>0;return()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}}
(async()=>{let b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--mute-audio']});let total=0;
try{
 for(const file of files)for(const seed of seeds){
  const rand=random(seed),trace=[],seen=new Set(),errors=[],c=await b.newContext({viewport:{width:seed%2?1280:1920,height:seed%2?720:1080}});
  const p=await c.newPage(); p.setDefaultTimeout(5000);
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('requestfailed',q=>{if(!/ABORTED/.test(q.failure()?.errorText))errors.push([q.url(),q.failure()])});
  try{
   await p.clock.install();await p.goto(pathToFileURL(path.resolve(file)).href);
   const btn=n=>p.getByRole('button',{name:n,exact:typeof n==='string'}).first();
   await btn('Новая игра').click();await btn(/^Слот 1/).click();
   await p.waitForFunction(()=>activeSlot&&!slotOpening);
   if(file==='prototype.html'){await btn('Начать').click();await btn('Пропустить обучение').click()}
   for(let i=0;i<steps;i++){
    const snapshot=await p.evaluate(()=>{
      const stats=[coins,stock,tea,...Object.values(cropStock),...Object.values(purchasedIngredients),...Object.values(groundStock),...Object.values(potionStock),...Object.values(mirrorStock)];
      return {page,labMode,active:!!activeSlot,error:slotErrorMessage,ok:stats.every(n=>Number.isSafeInteger(n)&&n>=0),
        valid:activeSlot?validSlotState(slotSnapshot(Date.now())):null,modal:document.querySelector('.cover .dialog')?.getAttribute('aria-label')||null};
    });
    assert(snapshot.active,JSON.stringify(snapshot));assert(snapshot.ok&&snapshot.valid,JSON.stringify(snapshot));assert.deepEqual(errors,[]);
    seen.add(snapshot.page+(snapshot.page==='lab'?'/'+snapshot.labMode:''));
    if(rand()<.20){
      const amount=[250,1100,15000,45000,70000][Math.floor(rand()*5)];
      trace.push([i,'time',amount,snapshot.page,snapshot.modal]);await p.clock.fastForward(amount);continue;
    }
    const choices=await p.evaluate(()=>{
      const covers=[...view.querySelectorAll('.cover')],scope=covers.at(-1)||view;
      return [...scope.querySelectorAll('button:enabled')].map((q,index)=>({index,name:q.getAttribute('aria-label')||q.textContent.trim(),r:q.getBoundingClientRect().toJSON(),vis:getComputedStyle(q).visibility})).filter(q=>q.r.width>0&&q.r.height>0&&q.r.x>=0&&q.r.y>=0&&q.r.right<=innerWidth+2&&q.r.bottom<=innerHeight+2&&q.vis==='visible'&&!/^(В главное меню|Выйти|Новая игра|Загрузить)$/u.test(q.name));
    });
    if(!choices.length){trace.push([i,'escape',snapshot.page,snapshot.modal]);await p.keyboard.press('Escape');continue;}
    // Avoid spending every random step in a large catalogue grid.
    // Prefer actionable/transition controls part of the time.
    const actionChoices=choices.filter(q=>/^(Назад|Перейти|Открыть|К |В сад|Варить|Купить|Собрать|Измельчить|Перегнать|Посадить|Выполнить|Выбрать|Отмена|Готово|Продолжить|Настройки|Автоматизация|Заменить|Удалить)/u.test(q.name));
    const pool=actionChoices.length&&rand()<.57?actionChoices:choices;
    const pick=pool[Math.floor(rand()*pool.length)];
    trace.push([i,'click',pick.name,snapshot.page,snapshot.modal]);
    // Use real pointer actions, not direct domain calls; element may have been
    // replaced during a background tick, so verify its identity before click.
    const action=await p.evaluate(({index,name})=>{
      const covers=[...view.querySelectorAll('.cover')],scope=covers.at(-1)||view;
      const button=[...scope.querySelectorAll('button:enabled')][index];
      if(!button||(button.getAttribute('aria-label')||button.textContent.trim())!==name)return false;
      const r=button.getBoundingClientRect(),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return at===button||button.contains(at);
    },pick);
    if(action){await p.mouse.click(pick.r.x+pick.r.width/2,pick.r.y+pick.r.height/2);total++;}
    await p.waitForTimeout(15);
   }
   assert.deepEqual(errors,[]);console.log('PASS fuzz',file,'seed',seed,'steps',steps,'screens',Array.from(seen).sort().join(','));
  }catch(e){console.error('FAIL',file,seed,JSON.stringify(trace.slice(-40)),errors);throw e}
  finally{await c.close()}
 }
 console.log('UI fuzz clicks:',total)
}finally{await b.close()}
})().catch(err=>{console.error(err);process.exit(1)});
