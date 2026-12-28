'use strict';
// A synthetic visibility transition uses ordinary Page Visibility listeners, with a browser clock.
const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--mute-audio']});
 try{
 for(const file of ['prototype.html','prototype-stocked.html','prototype-unlocked.html']){
  const ctx=await browser.newContext({offline:true,viewport:{width:1280,height:720}});
  const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(String(e)));
  const click=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first().click();
  const hide=hidden=>p.evaluate(hidden=>{
   for(const [key,value] of [['hidden',hidden],['visibilityState',hidden?'hidden':'visible']]){
    if(hidden)Object.defineProperty(document,key,{value,configurable:true});
    else delete document[key];
   }
   document.dispatchEvent(new Event('visibilitychange'));
  },hidden);
  await p.clock.install();await p.goto(pathToFileURL(path.resolve(file)).href);
  await click('Новая игра');await click(/Слот 1/);await p.waitForFunction(()=>activeSlot&&!slotOpening);
  for(const name of ['Начать','Пропустить обучение'])if(await p.getByRole('button',{name,exact:true}).isVisible())await click(name);
  // A transient notice already on screen survives suspension and resumes on return.
  await p.evaluate(()=>notice('Проверка видимости'));await hide(true);await p.clock.fastForward(15000);
  assert.equal(await p.evaluate(()=>Boolean(currentNotice)&&noticeTimer===null),true);
  await hide(false);assert.equal(await p.evaluate(()=>currentNotice.textContent),'Проверка видимости');
  await p.clock.fastForward(7100);assert.equal(await p.evaluate(()=>currentNotice===null),true);
  // Seed the durable queue exactly as an unlock would, then enter Orders in the background.
  const msg='Новые рецепты · Проверка видимости';
  await hide(true);
  await p.evaluate(msg=>{const s=discoveries.snapshot();s.notices=[msg];discoveries.init({discoveries:s});saveGame();page='orders';render()},msg);
  await p.clock.fastForward(15000);
  assert.equal(await p.evaluate(()=>currentNotice===null),true);
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem(activeSlot.key)).discoveries.notices),[msg]);
  // Deliver but cover the first frame; reload must not discard this unread notification.
  await p.evaluate(()=>{delete document.hidden;delete document.visibilityState;document.dispatchEvent(new Event('visibilitychange'));discoveries.flush();dialog('Проверка',[['Закрыть']]);saveGame()});
  assert.deepEqual(await p.evaluate(()=>discoveries.snapshot().notices),[msg]);
  await p.reload();await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);
  await click('Открыть ЗАКАЗЫ');
  await p.waitForFunction(msg=>currentNotice?.textContent===msg&&discoveries.snapshot().notices.length===0,msg);
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem(activeSlot.key)).discoveries.notices),[]);
  await p.reload();await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);await click('Открыть ЗАКАЗЫ');
  assert.equal(await p.getByText(msg,{exact:true}).count(),0);
  assert.deepEqual(errors,[]);await ctx.close();console.log('PASS discovery notification visibility:',file);
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
