const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dist='tmp/final-review/', file=process.argv[2]||'prototype.html';
const F=fs.readFileSync(file,'utf8');
for(const m of F.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(m[1],{filename:file});
(async()=>{
 const browser=await chromium.launch({executablePath:(process.env.CHROME_PATH || undefined)});
 try{
 for(const [w,route,lea,night] of [[1280,'warm',false,'boat'],[1920,'caravan',true,'beacons']]){
  const c=await browser.newContext({viewport:{width:w,height:w*9/16}});
  const p=await c.newPage();p.setDefaultTimeout(4500);
  const errors=[];const stats={brews:0,harvests:0,purchases:0,ground:0,distills:0};
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  p.on('requestfailed',q=>{if(!/ERR_ABORTED/.test(q.failure()?.errorText))errors.push([q.url(),q.failure()])});
  const ev=(s,arg)=>p.evaluate(s,arg), btn=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first();
  const click=name=>btn(name).click();
  const shot=async n=>{await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(x=>x.decode().catch(()=>{})))});await Promise.resolve({path:dist+'walk-'+w+'-'+n+'.png'})};
  let action='';const hit=async(...names)=>{for(const name of names){
   action=name;
   await p.evaluate(name=>{
    const root=view.querySelector('.cover')||view;
    const all=[...root.querySelectorAll('button:enabled')];
    const label=b=>b.getAttribute('aria-label')||b.innerText.trim();
    const b=all.find(b=>name.startsWith('*')?label(b).startsWith(name.slice(1)):name.startsWith('~')?label(b).includes(name.slice(1)):label(b)===name);
    if(!b)throw Error(page+' '+name+' not found in '+all.map(label).join(' | '));
    b.click();
   },name)
  }};
  const fast=async ms=>p.clock.fastForward(Math.ceil(ms)+320);
  const completed=[],brewed=new Set(),delivered=new Set();
  // The same customer can have both a commission and an ordinary request.
  const selectRow=async index=>{
    action='order row '+(index+1);
    const row=p.getByRole('button',{name:/ · .* · /}).nth(index);
    const customer=await ev(i=>orders[i].customer,index);
    assert((await row.getAttribute('aria-label')).startsWith(customer+' · '));
    await row.click();
    assert.equal(await ev('orderSelected'),index);
  };
  const fulfill=async()=>{
    const before=await ev(()=>{
      const order=orders[orderSelected];
      return {order,coins,completedOrders,commissionIndex,reward:orderReward(order),ready:orderReady(order),
        remaining:orderItems(order).map(({id,quantity})=>[id,potionCount(id)-quantity])};
    });
    const {order,reward}=before;
    assert(before.ready);
    assert(Number.isSafeInteger(reward)&&reward>0,'Invalid reward for '+JSON.stringify(order));
    assert.equal(before.commissionIndex,completed.length);
    await click('Выполнить');
    assert.deepEqual(await ev('[completedOrders,coins]'),[before.completedOrders+1,before.coins+reward]);
    assert.deepEqual(await ev(rows=>rows.map(([id])=>[id,potionCount(id)]),before.remaining),before.remaining);
    if(order.goal==='commission'){
      completed.push(order.commission);
      for(const {id} of order.items)delivered.add(id);
    }
    assert.equal(await ev('commissionIndex'),completed.length,'Commission progress after delivery');
  };
  const home=async()=>{for(let i=0;i<8;i++){if(await ev('page==="home"'))return;await hit('Назад')}throw Error('back loop')};
  const resume=async()=>{await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);await click('Открыть ЗАКАЗЫ')};
  const reload=async()=>{await home();await click('В главное меню');await resume()};
  const checkpoint=async entry=>{
    const snapshot=()=>ev(()=>({
      slot:activeSlot.number,commissionIndex,completedOrders,coins,rep:reputation(),
      order:orders[1],stock:orderItems(orders[1]).map(item=>potionCount(item.id)),
      fair:fairProject,helped:[...afterFair.completed].sort()
    }));
    const before=await snapshot();
    assert.equal(before.commissionIndex,completed.length);
    assert.equal(await ev('JSON.parse(localStorage.getItem(activeSlot.key)).commissionIndex'),completed.length);
    await p.reload();await resume();
    assert.deepEqual(await snapshot(),before,'Commission changed across a page reload');
    await click('Поручение «'+entry.title+'»');
    assert.equal(await ev('orderSelected'),1);
    assert(await p.getByText(entry.story,{exact:true}).isVisible());
  };
  const waitTool=async e=>fast(await ev(e+'-Date.now()'));
  // Follow the same production links for an order, a higher potion and its cube inputs.
  const produce=async(id)=>{
    const essence=await ev(id=>Object.hasOwn(essenceRecipes,id),id);
    assert.deepEqual(await ev('[labMode,labMode==="distillery"?distillRecipe:labRecipe]'),
      [essence?'distillery':'cauldron',id]);
    for(let i=0;i<48;i++){
     const [kind,source,qty,missing]=await ev(`(()=>{
      if(labMode==='mortar') {
       const n=ingredientCount(grindIngredient);
       if(n>0)return ['grind',grindIngredient];
       return [plants.some(p=>p.id===grindIngredient)?'plant':'shop',grindIngredient,1,1]
      }
      if(labMode==='distillery'){
       let dep=essenceRecipes[distillRecipe].inputs.find(x=>distillInputCount(x)<distillQuantity);
       return dep?['potion',dep]:['distill',distillRecipe,distillQuantity]
      }
      const need=brewCosts(labRecipe,brewQuantity).find(([id,n])=>ingredientCount(id)<n);
      if(!need)return ['brew',labRecipe,brewQuantity];
      const [id,n]=need;
      return [plants.some(p=>p.id===id)?'plant':shopItems.some(p=>p.id===id)?'shop':id in groundStock?'mortar':'essence',id,n,n-ingredientCount(id)];
     })()`);
     if(kind==='plant'){
      const [name,seconds,amount]=await ev('(()=>{const plant=plants.find(x=>x.id==="'+source+'");return [plant.name,plantGrowthSeconds(plant),harvestAmount(plant.id)]})()');
      await hit('Вырастить в саду: '+name);
      for(let j=0;j<Math.ceil(missing/amount);j++)await hit('Посадить','*'+name+' ·');
      await fast(seconds*1000);for(let j=0;j<Math.ceil(missing/amount);j++)await hit('Собрать '+name);
      await hit('Назад');stats.harvests++;
     } else if(kind==='shop'){
      const [name,price,money]=await ev('(()=>{const item=shopItems.find(x=>x.id==="'+source+'");return [item.name,item.price,coins]})()');
      assert(money>=missing*price,'Out of money '+money+' need '+missing*price+' '+name);
      const desired=await ev('labMode==="mortar"?(requestedPowder||1):'+missing);
      await hit('Купить в магазине: '+name);assert.equal(await ev('shopQuantity'),desired);
      await hit('Купить за '+desired*price,'Назад');assert.equal(await ev('coins'),money-desired*price);stats.purchases++;
     } else if(kind==='mortar'){
      await hit('Измельчить в ступке: '+await ev('ingredientName("'+source+'")'));
      if(stats.ground===0){await shot('mortar-first');if(process.env.FINAL)assert.doesNotMatch(await p.locator('body').innerText(),/Измельчите кристалл/)}
     } else if(kind==='grind'){
      await hit('Измельчить');await waitTool('grindingEnd');await hit('Собрать измельчённые ингредиенты','Назад');stats.ground++;
     } else if(kind==='essence'){
      await hit('К кубу: '+await ev('ingredientName("'+source+'")'));
      assert.equal(await ev('distillQuantity'),Math.min(missing,await ev('distillCapacity()')));
     } else if(kind==='potion'){
      await hit('К рецепту: '+await ev('potionData["'+source+'"].name'));await produce(source);await hit('Назад');
     } else if(kind==='distill'){
      const n=await ev('potionCount(distillRecipe)');
      await hit('Перегнать');await waitTool('distillBatch.end');await hit('*Собрать эссенци');stats.distills++;
      assert.equal(await ev(id=>potionCount(id),source),n+qty,source);
      if(essence){assert.equal(source,id);return}
      await hit('Назад');
     } else if(kind==='brew'){
      assert.equal(source,id);
      const n=await ev('potionCount(labRecipe)');
      await hit('Варить');await waitTool('brewEnd');await hit('Собрать зелье');stats.brews++;
      assert.equal(await ev('potionCount(labRecipe)'),n+qty);brewed.add(id);return;
     }
    }
    throw Error('production cycle '+id);
  };
  const craftOrder=async()=>{
   const [index,order]=await ev('[orderSelected,orders[orderSelected]]');
   // A cube batch can consume a potion that is also required in the mixed order.
   const seen=new Set();
   for(;;){
    const [pageName,selected,current,counts,need]=await ev(()=>{
      const current=orders[orderSelected],items=orderItems(current);
      const missing=items.find(x=>potionCount(x.id)<x.quantity);
      return [page,orderSelected,current,items.map(x=>potionCount(x.id)),
        missing&&{id:missing.id,cube:Object.hasOwn(essenceRecipes,missing.id)}];
    });
    assert.deepEqual([pageName,selected,current],['orders',index,order],'Return to original order');
    if(!need)return;
    const key=counts.join(',');
    assert(!seen.has(key),'No production progress for '+JSON.stringify(order)+' at '+key);
    seen.add(key);
    await hit(need.cube?'К кубу':'К рецепту');
    await produce(need.id);await hit('К заказам');
   }
  };
  try{
   await p.clock.install();await p.goto(pathToFileURL(file).href);
   await click('Новая игра');await click(/^Слот 1/);await p.waitForFunction(()=>activeSlot&&!slotOpening);await shot('start');await click('Начать');
   await click('Открыть ИНГРЕДИЕНТЫ');await click('Открыть Сад');await click('Посадить');await click(/^Мятнолист/);
   await fast(20000);await click('Собрать Мятнолист');await click('Назад');await click('Назад');await click('Открыть ЗАКАЗЫ');
   assert.deepEqual(await ev('[coins,stock,tea,orders.length]'),[15,3,0,2]);
   await click('К рецепту');await click('Варить');await fast(15000);await click('Собрать зелье');await click('Назад');await fulfill();
   await shot('first');assert.deepEqual(await ev('[stock,tea,coins,orders.length]'),[1,0,30,1]);
   await reload();assert.equal(await p.locator('.lesson,.lesson-target').count(),0);
   for(let i=2;i<=4;i++){
    await craftOrder();await fulfill();await shot('order-'+i);
    const body=await p.locator('body').innerText();
    if(process.env.FINAL){
     assert.doesNotMatch(body,/куб/iu);
     assert.deepEqual(await ev('[orders.length,coins,potionRecipeOpen("sun")]'),[[0,1,2,1,3][i],[0,30,45,54,63][i],i===4]);
    }
   }
   const catalog=await ev(()=>commissions);
   const earlyGates=Array.from({length:12},(_,i)=>8+i*2);
   assert.deepEqual(catalog.map(x=>x.gate),[...earlyGates,...Array(8).fill(null)]);
   assert.equal(new Set(catalog.map(x=>x.id)).size,catalog.length);
   const completeCommission=async()=>{
    const entry=catalog[completed.length];
    const [order,rep,helped]=await ev('[orders[1],reputation(),afterFair.completed.size]');
    assert(entry,'Unexpected extra commission');
    assert.equal(order.goal,'commission',entry.id);
    assert.equal(order.commission,entry.id);
    assert.equal(order.type,'mixed');
    assert.equal(order.id,entry.items[0].id);
    assert.equal(order.quantity,1);
    assert.equal(order.customer,entry.customer);
    assert.deepEqual(order.items,entry.items);
    assert(order.items.every(x=>Number.isInteger(x.quantity)&&x.quantity>=1&&x.quantity<=3));
    if(entry.gate!==null)assert(rep>=entry.gate,entry.id+' below its reputation threshold');
    else{
     assert.equal(helped,2);
     assert.equal(await p.getByRole('button',{name:'Ночной рейс',exact:true,disabled:false}).count(),0);
    }
    await selectRow(1);
    assert(await p.getByText(entry.story,{exact:true}).isVisible(),entry.title);
    // Load both an unfinished order halfway through and a prepared late delivery.
    if(completed.length===catalog.length/2)await checkpoint(entry);
    await craftOrder();
    if(completed.length===(earlyGates.length+catalog.length)/2)await checkpoint(entry);
    await fulfill();
    console.log(w,'commission',completed.length,entry.id);
   };
   let fairChosen=false;
   for(let i=0;i<45+earlyGates.length;i++){
    if(await ev('fairProject.delivered===2')&&completed.length===earlyGates.length)break;
    if(await btn('Позже').isVisible()){await shot('invite');await click('Позже')}
    const [rep,state,canChoose]=await ev(key=>[reputation(),orderProgress(),fairRoutes[key].deliveries[0].every(potionRecipeOpen)],route);
    if(!fairChosen&&canChoose&&await btn('Лунная ярмарка').isVisible()){
      await click('Лунная ярмарка');await shot('pick');await click(route==='warm'?/Выбрать маршрут «Тёплый/:/Выбрать маршрут «Защита/);fairChosen=true;
    }
    const order=await ev(()=>{
      const fresh=orders.findIndex(o=>orderItems(o).some(x=>x.id!=='tea'&&!completedPotionOrders.has(x.id)));
      const index=orders[1]?.goal?1:fresh<0?2:fresh;
      return {index,items:orderItems(orders[index]),goal:orders[index].goal};
    });
    console.log(w,'rep',rep,'effective',state,order.goal||'normal',order.items.map(x=>x.id+'x'+x.quantity).join('+'));
    if(order.goal==='commission')await completeCommission();
    else{
     await selectRow(order.index);
     await craftOrder();assert.equal(await ev('orderSelected'),order.index);
     if(order.goal==='fair')await shot('fair-'+await ev('fairProject.delivered'));
     await fulfill();
    }
    if(i===4)await reload();
   }
   assert.equal(await ev('fairProject.delivered'),2);
   assert.equal(await ev('fairProject.route'),route);
   assert.equal(completed.length,earlyGates.length);
   await reload();
   for(const event of (lea?['Сад','Огни']:['Огни','Сад'])){
    await click('После ярмарки');await shot('event-'+event);await click(new RegExp('Выбрать событие «'+event));
    assert.equal(await ev('orders[orderSelected].goal'),'afterfair');
    await craftOrder();await fulfill();
   }
   assert(await ev('afterFair.completed.size===2&&distillCapacity()===3&&mirrorUnlocked()'));
   while(completed.length<catalog.length)await completeCommission();
   assert.deepEqual(completed,catalog.map(x=>x.id));
   for(const id of ['sight','ethereal','breath','lucid']){
    assert(brewed.has(id),'Higher potion not brewed: '+id);
    assert(delivered.has(id),'Higher potion missing from commissions: '+id);
   }
   await click('Ночной рейс');await click(night==='boat'?'Зажечь маяки':'Провести лодку');await click('Ночной рейс');await click(night==='boat'?'Провести лодку':'Зажечь маяки');await reload();
   assert.deepEqual(await ev('[commissionIndex,orders[1].goal,orders[1].route]'),[catalog.length,'voyage',night]);
   await hit('*Торговец Савва · '+(night==='boat'?'Ночной взгляд':'Эссенция лунного света'));await craftOrder();await shot('voyage');await fulfill();
   assert(await ev('afterFair.sailed'));
   await click('Шкатулка');await click('К котлу');await shot('legacy');await produce('legacy');await click('К заказам');await click('Шкатулка');await click('Выпить');
   await click('Закрыть');await reload();await click('Шкатулка');await click('Создать ключ');await click('Открыть');await shot('end');await click('Закрыть');
   await reload();await click('Эпилог');await click('Закрыть');await click('Заказы Саввы');await shot('dock');
   assert.deepEqual(await ev('[afterFair.master,potionCount("legacy"),afterFair.legacyStage]'),[true,0,3]);
   assert.equal(await ev('commissionIndex'),catalog.length);
   assert.deepEqual(errors,[]);
   console.log('PASS',w,route,night,stats,await ev('[completedOrders,reputation(),coins]'));
  }catch(e){console.error(action,errors,completed,await ev('[page,labMode,labRecipe,orderSelected,orders]'),await p.locator('body').innerText());await shot('failed');throw e}
  finally{await c.close()}
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
