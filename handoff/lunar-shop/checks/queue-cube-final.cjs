
const fs=require('fs'),files=['prototype.html','prototype-stocked.html','prototype-unlocked.html'];const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');const {pathToFileURL}=require('url'),path=require('path'),assert=require('assert').strict;
(async()=>{let b=await chromium.launch({executablePath:(process.env.CHROME_PATH || undefined),headless:true});
for(const f of files){
let p=await b.newPage({viewport:{width:1280,height:720}}),errors=[];p.setDefaultTimeout(3300);
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});p.on('requestfailed',r=>errors.push(r.url()));
for(const t of fs.readFileSync(f,'utf8').match(/<script>([\s\S]*?)<\/script>/g)||[])new Function(t.slice(8,-9));
await p.clock.install();await p.goto(pathToFileURL(path.resolve(f)).href);
const click=async(name)=>p.getByRole('button',{name,exact:typeof name==='string'}).first().click(),ev=s=>p.evaluate(s);
await click('Новая игра');await click(/Слот 1/);await p.waitForFunction(()=>activeSlot&&!slotOpening);
if(f==='prototype.html')await click('Начать');
await ev("fairProject.delivered=2;commissionIndex=ferryStart;upgradeLevels.distill_queue=1;upgradeLevels.distill_collect=0; Object.assign(potionStock,{night:8,dream:8,weather:8,sun:8,lunar_essence:0,solar_essence:0})");
await click('Открыть ЛАБОРАТОРИЯ');await click('Перегонный куб');await click('Перегнать');
await click(/выбрать эссенцию/);await click('Эссенция ясного неба');await click('В очередь');
assert.deepEqual(await ev('[potionStock.night,potionStock.dream,potionStock.weather,potionStock.sun]'),[7,7,7,7]);
await click('Открыть очередь куба');await click('Отменить');await click('Готово');
assert.deepEqual(await ev('[potionStock.weather,potionStock.sun]'),[8,8]);
for(let i=0;i<4;i++)await click('В очередь');
assert.deepEqual(await ev("[startDistillation('solar_essence'),distillQueue.length,potionStock.sun]"),[false,4,4]);
await click('Открыть очередь куба');await p.getByRole('switch').click();await click('Готово');
await p.clock.fastForward(25200);
assert.deepEqual(await ev('[distillBatch,distillReady,distillQueue.length]'),[null,'lunar_essence',4]);
await p.reload();await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);assert(await ev('commissionIndex===ferryStart&&!nightAvailable()'));assert.deepEqual(await ev('[distillAutomation,distillReady,distillQueue.length]'),[false,'lunar_essence',4]);
await click('Открыть ЛАБОРАТОРИЯ');await click('Перегонный куб');await click('Открыть очередь куба');await click('Запустить следующую');await p.getByRole('switch').click();await click('Готово');
await p.clock.fastForward(25200);
assert.deepEqual(await ev('[finishedDistills,distillBatch.id,distillQueue.length]'),[['lunar_essence','solar_essence'],'solar_essence',2]);
/*shot*/
await click(/Собрать эссенции/);assert.deepEqual(await ev('[potionStock.lunar_essence,potionStock.solar_essence,distillReady]'),[1,1,null]);
await ev("distillBatch.end-=90000;saveGame(Date.now()-90000);activeSlot=null");await p.reload();await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);
assert.deepEqual(await ev('[distillBatch,finishedDistills.length,distillQueue.length,potionStock.sun]'),[null,3,0,4]);
await ev("upgradeLevels.distill_collect=1;advanceProduction(Date.now());saveGame()");
await p.reload();await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);
assert.deepEqual(await ev('[potionStock.solar_essence,finishedDistills.length]'),[4,0]);
assert.deepEqual(await ev("potionStock.night=0;[startDistillation('lunar_essence'),potionStock.dream]"),[false,7]);
await ev("startDistillation('solar_essence');startDistillation('solar_essence');distillBatch.end-=8000000;saveGame(Date.now()-8000000);activeSlot=null");
await p.reload();await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);
assert.deepEqual(await ev('[potionStock.solar_essence,distillBatch,distillQueue.length]'),[6,null,0]);
await ev("const old=JSON.parse(localStorage.getItem(activeSlot.key));delete old.commissionIndex;delete old.finishedDistills;delete old.distillAutomation;delete old.distillQueue;delete old.upgradeLevels.distill_queue;delete old.upgradeLevels.distill_collect;old.distillReady='lunar_essence';localStorage.setItem(activeSlot.key,JSON.stringify(old))");
await p.reload();await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);
assert(await ev('commissionIndex===ferryStart&&JSON.parse(localStorage.getItem(activeSlot.key)).commissionIndex===ferryStart'));
assert.deepEqual(await ev('[distillReady,distillAutomation,distillQueueLimit()]'),['lunar_essence',true,0]);
await click('Открыть ЛАБОРАТОРИЯ');await click('Перегонный куб');await click('Собрать эссенцию');
assert.equal(await ev('potionStock.lunar_essence'),2);
assert.deepEqual(await ev("const now=Date.now();distillBatch={id:'solar_essence',quantity:1,end:now-8000000+7200000+12345};advanceOffline(now-8000000,now);[distillBatch.end-now,distillReady]"),[12345,null]);
await ev('document.fonts.ready');assert.deepEqual(errors,[]);console.log('PASS',f);await p.close()
}await b.close()})().catch(e=>{console.error(e);process.exit(1)})
