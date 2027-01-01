'use strict';
// Run from handoff/lunar-shop: node checks/regression-tea.cjs [prototype*.html ...]
const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');

async function game(p){
 const ev=s=>p.evaluate(s);
 const act=async(...names)=>{for(const name of names)await p.evaluate(name=>{
   const els=Array.from((view.querySelector('.cover')||view).querySelectorAll('button:not(:disabled)'));
   const labels=els.map(b=>b.getAttribute('aria-label')||b.innerText.trim());
   const idx=labels.findIndex(l=>name.startsWith('*')?l.startsWith(name.slice(1)):l===name);
   if(idx<0)throw Error(page+': missing '+name+'; choices: '+labels.join(', '));els[idx].click();
 },name)};
 const fast=ms=>p.clock.fastForward(ms+350);
 const plant=async count=>{for(let i=0;i<count;i++)await act('Посадить','*Мятнолист');await fast(20000);for(let i=0;i<count;i++)await act('Собрать Мятнолист')};
 await act('Новая игра','*Слот 1');await p.waitForFunction(()=>activeSlot&&!slotOpening);await act('Начать','Открыть ИНГРЕДИЕНТЫ','Открыть Сад');
 await plant(1);await act('Назад','Назад','Открыть ЗАКАЗЫ');
 assert.deepEqual(await ev('[orders.length,commissionIndex]'),[2,0]);
 for(let i=0;i<4;i++){
   assert.equal(await ev('teaOrderLeaves(orders[0])'),0);
   await act('К рецепту');
   if(await ev('stock<2')){await act('Вырастить в саду: Мятнолист');await plant(1);await act('Назад')}
   await act('Варить');await fast(15000);await act('Собрать зелье','Назад');
   const [before,leaves]=await ev('[coins,stock]');await act('Выполнить');
   assert.deepEqual(await ev("[orders.length,reputation(),commissionIndex,potionRecipeOpen('sun')]"),[[1,2,1,3][i],i+1,0,i===3]);
   assert.deepEqual(await ev('[completedOrders,coins,stock,tea]'),[i+1,before+[15,15,9,9][i],leaves,0]);
 }
 assert.deepEqual(await ev('[coins,teaOrderLeaves(orders[0]),orderItems(orders[0]),recipeCosts.tea]'),[63,5,[{id:'tea',quantity:1}],{mintleaf:2}]);
 // Round-trip a live order stored with the original id/quantity/customer schema.
 assert(await ev('saveGame()'));const old=await ev('JSON.parse(localStorage.getItem(activeSlot.key)).orders[0]');
 assert.deepEqual(Object.keys(old).sort(),['customer','id','quantity']);
 await act('Назад','В главное меню');await p.getByRole('button',{name:'Продолжить',exact:true}).click();await p.waitForFunction(()=>activeSlot&&!slotOpening);await act('Открыть ЗАКАЗЫ');
 assert.deepEqual(await ev('[orders[0],teaOrderLeaves(orders[0]),orderReady(orders[0])]'),[old,5,false]);
 const rep=await ev('reputation()');let needRaw=0;
 for(let i=0;i<4;i++){
   const snapshot=await ev('[stock,tea,coins,completedOrders]');
   assert.match(await p.locator('body').innerText(),/мятнолист × 5/i);assert.match(await p.locator('body').innerText(),/Свежий мятнолист/);
   if(await ev('stock<2')){await act('В сад');await plant(1);await act('Назад')}
   await act('К рецепту','Варить');await fast(15000);await act('Собрать зелье','Назад');
   if(await ev('stock<5')){
     needRaw++;const prev=await ev('[tea,stock,coins,completedOrders]');
     assert.equal(await ev('fulfillOrder(0,orders[0])'),false);assert.deepEqual(await ev('[tea,stock,coins,completedOrders]'),prev);
     assert(await p.getByRole('button',{name:'Выполнить',exact:true}).isDisabled());
     await act('В сад');await plant(3);await act('Назад');assert.equal(await ev('page'), 'orders');
   }
   const [t,s,c,n]=await ev('[tea,stock,coins,completedOrders]');
   assert.deepEqual([t,c,n],[1,snapshot[2],4+i]);assert(s>=5);
   await act('Выполнить');assert.deepEqual(await ev('[tea,stock,coins,completedOrders,reputation()]'),[0,s-5,c+9,n+1,rep]);
   if(await ev('stock>=5')){const prev=await ev('[tea,stock,coins,completedOrders]');
     assert.equal(await ev('fulfillOrder(0,orders[0])'),false);assert.deepEqual(await ev('[tea,stock,coins,completedOrders]'),prev)}
   assert.equal(await ev("Object.hasOwn(potionStock,'mintleaf')"),false);
 }
 assert(needRaw>0);
 assert.deepEqual(await ev('[commissionIndex,currentCommission(),reputation()]'),[0,null,4]);
 // Deterministic stock boundaries, including a stale order object; isolated disposable game.
 const cases=await p.evaluate(()=>{
   const results=[];
   for(const [t,s] of [[0,5],[1,4],[0,0]]){tea=t;stock=s;const order=orders[0],prev=[tea,stock,coins,completedOrders];results.push([orderReady(order),fulfillOrder(0,order),JSON.stringify(prev)===JSON.stringify([tea,stock,coins,completedOrders])])}
   tea=2;stock=10;const old=orders[0];results.push(fulfillOrder(0,old),fulfillOrder(0,old),[tea,stock]);return results;
 });assert.deepEqual(cases,[[false,false,true],[false,false,true],[false,false,true],true,false,[1,5]]);
 console.log('PASS: 4 introductory + 4 standing deliveries; progression, zero shop costs, saves, board, garden, atomic inventory.');
}

async function grid(p){
 const d=await p.evaluate(()=>{
  // New temporary tab/context only; normal orders pay no progression or delivery bonuses.
  completedOrders=30;legacyProgress=30;
  commissionIndex=commissions.filter(c=>c.gate!==null&&c.gate<=legacyProgress).length;
  for(const id of Object.keys(potionData))completedPotionOrders.add(id);
  const ts=orders[0]={id:'tea',quantity:1,customer:'Травница Мира'}, extra=teaOrderLeaves(ts);
  const prices=dealBonus.map((_,level)=>{upgradeLevels.deals=level;return Object.fromEntries(Object.keys(recipeCosts).map(id=>[id,orderReward(id==='tea'?ts:{id,quantity:1})]))});
  return {extra,prices,recipes:recipeCosts,seconds:brewSeconds,plants:Object.fromEntries(plants.map(p=>[p.id,p.seconds])),shop:Object.fromEntries(shopItems.map(p=>[p.id,p.price])),
    durations:timeReduction.map(v=>(100-v)/100),grind:Object.fromEntries(Object.entries(grindRecipes).map(([id,p])=>[p.id,id])),essence:Object.fromEntries(Object.entries(essenceRecipes).map(([id,p])=>[id,p.inputs])),distill:distillDuration/1000};
 });
 assert.equal(d.extra,5);assert.deepEqual(d.recipes.tea,{mintleaf:2});assert.equal(d.prices[0].tea,9);
 const ids=Object.keys(d.recipes).filter(id=>id!=='legacy');assert.equal(ids.length,25);
 const workloads={};
 for(const id of ids){
  const w={mint:0,other:0,brew:0,grind:0,distill:0,shop:{}};
  function consume(k,n){
    if(Object.hasOwn(d.plants,k))w[k==='mintleaf'?'mint':'other']+=d.plants[k]*n;
    else if(Object.hasOwn(d.shop,k))w.shop[k]=(w.shop[k]||0)+n;
    else if(Object.hasOwn(d.grind,k)){w.grind+=20*n;consume(d.grind[k],n)}
    else if(Object.hasOwn(d.essence,k)){w.distill+=d.distill*n;for(const i of d.essence[k])consume(i,n)}
    else{w.brew+=d.seconds[k]*n;for(const [i,q] of Object.entries(d.recipes[k]))consume(i,q*n)}
  }
  consume(id,1);if(id==='tea')consume('mintleaf',d.extra);
  w.cost=[false,true].map(bulk=>Object.entries(w.shop).reduce((sum,[k,n])=>sum+(bulk?Math.ceil(3*n*d.shop[k]*9/10)/3:n*d.shop[k]),0));
  workloads[id]=w;
 }
 let count=0,min=Infinity,worst='';
 for(const beds of [3,4,5,6])for(const soil of [0,1,2])for(const water of d.durations)for(const speed of d.durations)for(const cap of [1,2,3])
 for(const mortar of [3,6])for(const cube of [1,3])for(const [level,prices] of d.prices.entries())for(const bulk of [0,1]){
  const rate=id=>{const w=workloads[id],garden=(w.mint/(3+soil)+w.other/(2+soil))*water/beds;
   return 60*(prices[id]-w.cost[bulk])/Math.max(garden,w.brew*speed/cap,w.grind/mortar,w.distill/cube)};
  const tea=rate('tea');assert(tea>0);for(const id of ids){if(id==='tea')continue;const ratio=rate(id)/tea;
   if(ratio<min){min=ratio;worst=JSON.stringify({id,beds,soil,water,speed,cap,mortar,cube,level,bulk,tea,rate:rate(id)})}
  }count++;
 }
 assert.equal(count,62208);assert(min>=1.1-1e-10,worst);console.log('PASS grid',count,'configurations × 24 recipes; minimum ratio',min.toFixed(5),worst);
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
 for(const name of process.argv.slice(2).length?process.argv.slice(2):['prototype.html','prototype-stocked.html','prototype-unlocked.html']){
  const ctx=await browser.newContext({offline:true,viewport:{width:1280,height:720}}),errors=[];try{
   const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));p.setDefaultTimeout(5000);
   await p.clock.install();await p.goto(pathToFileURL(path.resolve(name)).href);
   console.log(name);if(await p.evaluate(()=>legacySaveKey==='lunar-shop:standard:v1'))await game(p);
   await grid(p);assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
