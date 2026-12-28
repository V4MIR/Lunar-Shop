'use strict';
// From handoff/lunar-shop: node checks/regression-last-slot.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),{pathToFileURL}=require('node:url');
const files=['prototype.html','prototype-stocked.html','prototype-unlocked.html'];
const t=Date.UTC(2026,11,28,15),hour=3600000;
const btn=(p,name)=>p.getByRole('button',{name,exact:typeof name==='string'}).first();
const click=(p,n)=>btn(p,n).click();
const wait=p=>p.waitForFunction(()=>!!activeSlot&&!slotOpening,null,{timeout:5000});
const opened=p=>p.evaluate(()=>activeSlot.number);
const visit=async(p,n,mode)=>{await click(p,mode);await click(p,new RegExp('^Слот '+n));if(mode==='Новая игра'&&await btn(p,'Начать заново').count())await click(p,'Начать заново');await wait(p);assert.equal(await opened(p),n)};
const resume=async(p,n)=>{await click(p,'Продолжить');await wait(p);assert.equal(await opened(p),n)};
const del=async(p,n)=>{await click(p,'Загрузить');await click(p,'Удалить сохранение из слота '+n);await click(p,'Удалить');await p.waitForFunction(n=>!slotOpening&&!readSlot(n).saved,n,{timeout:5000});await p.reload()};
const url=f=>pathToFileURL(path.resolve(f)).href;
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
 for(const f of files){
  const c=await b.newContext(),p=await c.newPage(),q=await c.newPage(),errors=[];
  try{
   for(const a of [p,q])a.on('pageerror',e=>errors.push(String(e)));
   if(process.env.QA_VISITS_PREVIEW){
    const src=require('node:child_process').execFileSync('python',['-c',
     "import sys,pathlib;sys.path.insert(0,str(pathlib.Path.cwd().parents[2]));from wave3_lastslot import patch;sys.stdout.buffer.write(patch(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8-sig')).encode())",f],{encoding:'utf8',maxBuffer:8000000});
    await c.route('**/'+f,r=>r.fulfill({contentType:'text/html; charset=utf-8',body:src}));
   }
   for(const a of [p,q]){await a.clock.setFixedTime(new Date(t));await a.goto(url(f))}
   // Equal wall times and simultaneous choice of different slots must still have distinct order.
   await Promise.all([visit(p,1,'Новая игра'),visit(q,2,'Новая игра')]);
   const rank=await p.evaluate(()=>[readSlot(1).saved.visitOrder,readSlot(2).saved.visitOrder]);assert.deepEqual([...rank].sort((a,b)=>a-b),[1,2]);
   // Old tab's future-dated saves, even on exit, cannot steal Continue.
   await p.clock.setFixedTime(new Date(t+hour));await q.clock.setFixedTime(new Date(t-hour));
   await Promise.all([p.reload(),q.reload()]);await visit(q,2,'Загрузить');await q.reload();await resume(q,2);await q.reload();
   await visit(p,1,'Загрузить');await visit(q,2,'Загрузить');
   await p.evaluate(()=>saveGame());await p.reload();await q.reload();await resume(p,2);await p.reload();
   // Overwriting slot 1 is an explicit activation, not the resurrection of its old rank.
   await p.clock.setFixedTime(new Date(t-2*hour));await visit(p,1,'Новая игра');await p.reload();await resume(p,1);await p.reload();
   await visit(p,3,'Новая игра');await p.reload();await del(p,3);await resume(p,1);await p.reload();await del(p,1);await resume(p,2);await p.reload();
   // Historical slots with no rank still use most recent savedAt. A future legacy slot
   // cannot outrank an explicitly chosen save, but becomes the fallback after its deletion.
   await p.evaluate(({t,hour})=>{const s=readSlot(2).saved;delete s.visitOrder;
    localStorage.removeItem(readSlot(2).key);
    for(const [n,at] of [[1,t+hour],[2,t+3*hour],[3,t-2*hour]])localStorage.setItem(readSlot(n).key,JSON.stringify({...s,savedAt:at}));
   },{t,hour});await p.reload();await resume(p,2);await p.reload();await visit(p,3,'Загрузить');await p.reload();await resume(p,3);await p.reload();await del(p,3);await resume(p,2);
   assert.deepEqual(errors,[]);console.log('PASS',f,'concurrent slots, equal/backward/forward clocks, background saves, overwrite, deletion and legacy fallback');
  }finally{await c.close()}
 }
 console.log('PASS all modes');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
