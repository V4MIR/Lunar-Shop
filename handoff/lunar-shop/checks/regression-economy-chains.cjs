'use strict';
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const files=process.argv.length>2?process.argv.slice(2):['prototype.html','prototype-stocked.html','prototype-unlocked.html'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  for(const name of files){
   const ctx=await browser.newContext({viewport:{width:1920,height:1080},offline:true});
   const p=await ctx.newPage(),errors=[];
   p.setDefaultTimeout(7500);
   p.on('pageerror',err=>errors.push(err.message));
   p.on('requestfailed',q=>{if(/\.(png|svg|ttf|woff2?)($|\?)/.test(q.url()))errors.push(q.url())});
   const ev=s=>p.evaluate(s),button=n=>p.getByRole('button',{name:n,exact:typeof n==='string'}).first(),click=n=>button(n).click();
   await p.clock.install();await p.goto(pathToFileURL(name).href);await click('Новая игра');await click(/Слот 1/);
   await p.waitForFunction(()=>activeSlot&&!slotOpening);
   if(await button('Начать').isVisible())await click('Начать');
   if(await button('Пропустить обучение').isVisible())await click('Пропустить обучение');
   await p.clock.pauseAt(new Date(await ev('Date.now()+500')));
   const metrics=await ev(()=>{
    // Generate orders directly for many progress states, including legitimate stale references.
    const orig=Math.random;
    let seed=451,number=0,replaced=0,mixed=0;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>8)/16777216;
    try{for(let turn=0;turn<128;turn++){
     orders=[];orderSelected=0;completedOrders=0;completedPotionOrders.clear();
     legacyProgress=0;reputationBase=4;fairProject.route=null;fairProject.delivered=0;
     Object.assign(afterFair,{route:null,done:false,completed:new Set(),used:new Set(),practiced:new Set(),voyage:null,sailed:false,master:false,legacyStage:0});
     for(const id of [...Object.keys(potionData),...Object.keys(essenceRecipes)])potionStock[id]=300;
     upgradeLevels={slot:turn%2,capacity:turn%3,deals:turn%6};orderReplacementReadyAt=0;
     tea=100;stock=500;coins=15;ensureOrders();
     const ok=(value,detail)=>{if(!value)throw Error('Turn '+turn+' #'+completedOrders+': '+detail+' / '+JSON.stringify(orders))};
     for(let step=0;step<80&&!afterFair.sailed;step++){
      ok(validSlotState(slotSnapshot(Date.now())),'generated invalid order');
      ok(orders.length===(completedOrders<4?2-completedOrders%2:3+turn%2),'slot count');
      if(!inTeaIntro())ok(teaOrderLeaves(orders[0])===5,'repeat tea contract');
      for(const order of orders){
       const items=orderItems(order);
       ok(items.every(item=>Object.hasOwn(essenceRecipes,item.id)?fairProject.delivered===2:potionRecipeOpen(item.id)),'unknown ingredient');
       ok(items.length===new Set(items.map(item=>item.id)).size,'duplicate recipe in mixed bundle');
      }
      if(fairProject.delivered===0&&orderProgress()>=(turn%2?26:22)&&!fairProject.route){
       fairProject.route=turn%2?'caravan':'warm';syncProgressOrder();
      }
      if(fairProject.delivered===2&&afterFair.completed.size<2&&!orders[1].goal){
       const first=turn%3?'crossing':'orchard';
       afterFair.route=afterFair.completed.has(first)?(first==='orchard'?'crossing':'orchard'):first;
       afterFair.done=false;syncAfterFairOrder();
      }
      if(nightAvailable()&&!afterFair.voyage){
       afterFair.voyage='beacons';syncAfterFairOrder();
       const stale=orders[1];
       afterFair.voyage='boat';syncAfterFairOrder();
       ok(!fulfillOrder(1,stale),'changed route fulfilled');
       if(turn%2){afterFair.voyage='beacons';syncAfterFairOrder()}
      }
      if(!inTeaIntro()&&Math.random()<.36){
       const last=orders.length-1,old=orders[last],now=Date.now()+step*61000;
       if(replaceOrder(last,old,now)){
        replaced++;
        ok(!fulfillOrder(last,old),'replaced order fulfilled');
        ok(!orderItems(orders[last]).some(item=>orderItems(old).some(prev=>prev.id===item.id)),'old replacement');
        ok(!replaceOrder(last,orders[last],now+59000),'ignored cooldown');
       }
      }
      let candidates=orders.map((order,index)=>({order,index})).filter(({order})=>order.goal);
      if(!candidates.length||Math.random()<.32)candidates=orders.map((order,index)=>({order,index})).filter(({order})=>inTeaIntro()||orderItems(order).some(it=>!completedPotionOrders.has(it.id)));
      const {order,index}=candidates.length?pickOrderOption(candidates):{order:orders.at(-1),index:orders.length-1};
      const before=[coins,completedOrders,stock],items=orderItems(order),reward=orderReward(order),leaf=teaOrderLeaves(order);
      const quantities=items.map(it=>potionCount(it.id));
      if(order.type==='mixed'){
       mixed++;
       const id=items.at(-1).id,initial=potionStock[id];potionStock[id]=0;
       ok(!fulfillOrder(index,order)&&coins===before[0]&&potionCount(items[0].id)===quantities[0],'partial trade');
       potionStock[id]=initial;
      }
      ok(fulfillOrder(index,order)&&!fulfillOrder(index,order),'fulfill twice');
      ok(coins===before[0]+reward&&stock===before[2]-leaf&&completedOrders===before[1]+1,'funds/stock');
      ok(items.every((it,i)=>potionCount(it.id)===quantities[i]-it.quantity),'wrong quantities');
      number++;
     }
     ok(afterFair.sailed&&afterFair.completed.size===2,'night voyage inaccessible');
    }}finally{Math.random=orig}
    return {number,mixed,replaced};
   });
   console.log(name,metrics);
   await ev(()=>{
    page='lab';labMode='cauldron';labRecipe='wind';brewQuantity=3;
    upgradeLevels={capacity:2,queue:2,grinding:1,mortar_capacity:1,supplier:1,bulk:1,distill_queue:1};
    stock=8;tea=0;cropStock.spring_root=3;coins=21;purchasedIngredients={prismatic_crystal:1,wind_feather:0};
    groundStock.rainbow_powder=0;scheduleBrew('tea',1);scheduleGrind('prismatic_crystal',1);
    Object.assign(potionStock,{night:1,dream:2,sun:1,weather:1,lunar_essence:0,solar_essence:0});
    Object.assign(mirrorStock,{night:2,dream:1});startDistillation('solar_essence');
    render();
   });
   assert(await button(/Купить и в очередь · 22/).isDisabled());
   assert.deepEqual(await ev("[scheduleBrew('wind',3),coins,stock,cropStock.spring_root,brewQueue.length]"),[false,21,6,3,0]);
   await ev('coins=100;render()');await click(/Купить и в очередь · 22/);
   assert.deepEqual(await ev('[coins,stock,cropStock.spring_root,purchasedIngredients.wind_feather]'),[78,0,0,0]);
   await click('Открыть очередь котла');await click('Отменить');await click('Готово');
   assert.deepEqual(await ev('[coins,stock,cropStock.spring_root,purchasedIngredients.wind_feather]'),[78,6,3,3]);
   await click('Ступка');await ev("grindIngredient='prismatic_crystal';grindQuantity=3;render()");
   await click(/Купить и в очередь · 38/);
   assert.deepEqual(await ev('[coins,purchasedIngredients.prismatic_crystal,grindQueue.length]'),[40,0,1]);
   await click('Открыть очередь ступки');await click('Отменить');await click('Готово');
   assert.deepEqual(await ev('[coins,purchasedIngredients.prismatic_crystal,grindQueue.length]'),[40,3,0]);
   await click('Перегонный куб');await button('Увеличить количество').dblclick();await click('В очередь');
   const balance='[mirrorCount("night"),potionCount("night"),mirrorCount("dream"),potionCount("dream"),distillQueue.length]';
   assert.deepEqual(await ev(balance),[0,0,0,0,1]);
   assert.deepEqual(await ev('distillQueue[0].copies'),{night:2,dream:1});
   await click('Открыть очередь куба');await click('Отменить');await click('Готово');
   assert.deepEqual(await ev(balance),[2,1,1,2,0]);
   await click('В очередь');await p.clock.fastForward(25400);
   assert.deepEqual(await ev('[coins,finishedBrews.length,finishedGrinds.length,finishedDistills.length,distillBatch.quantity]'),[40,1,1,1,3]);
   await click(/Собрать эссенции/);await p.clock.fastForward(25200);await click(/Собрать эссенции/);
   assert.deepEqual(await ev('[potionCount("solar_essence"),potionCount("lunar_essence"),coins]'),[1,3,40]);
   await click('Котёл');await click(/^Собрать: 1/);await click('Ступка');await click(/^Собрать: 1/);
   assert.deepEqual(await ev('[tea,groundStock.rainbow_powder,coins]'),[1,1,40]);
   assert(await ev('saveGame()&&validSlotState(JSON.parse(localStorage.getItem(activeSlot.key)))'));
   assert.deepEqual(errors,[]);
   console.log('PASS supplier, cauldron, mortar, distillation, separate copies and real bottles');
   await ctx.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
