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
  const ev=s=>p.evaluate(s), btn=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first();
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
  const fulfill=async()=>{
    const before=await ev('[completedOrders,coins,orderReward(orders[orderSelected]),orderReady(orders[orderSelected])]');
    assert(before[3]);await click('Выполнить');
    assert.deepEqual(await ev('[completedOrders,coins]'),[before[0]+1,before[1]+before[2]]);
  };
  const home=async()=>{for(let i=0;i<8;i++){if(await ev('page==="home"'))return;await hit('Назад')}throw Error('back loop')};
  const inOrders=async()=>{if(await ev('page!=="orders"')){await home();await hit('Открыть ЗАКАЗЫ')}};
  const reload=async()=>{await home();await click('В главное меню');await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening);await click('Открыть ЗАКАЗЫ')};
  const waitTool=async e=>fast(await ev(e+'-Date.now()'));
  const brew=async(id)=>{
    assert(await ev('labRecipe==="'+id+'" && labMode==="cauldron"'));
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
      const need=brewCosts(labRecipe,1).find(([id,n])=>ingredientCount(id)<n);
      if(!need)return ['brew',labRecipe];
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
      await hit('К кубу: '+await ev('ingredientName("'+source+'")'));assert.equal(await ev('distillQuantity'),missing);
     } else if(kind==='potion'){
      await hit('К рецепту: '+await ev('potionData["'+source+'"].name'));await brew(source);await hit('Назад');
     } else if(kind==='distill'){
      await hit('Перегнать');await waitTool('distillBatch.end');await hit('*Собрать эссенци','Назад');stats.distills++;
     } else if(kind==='brew'){
      const n=await ev('potionCount(labRecipe)');
      await hit('Варить');await waitTool('brewEnd');await hit('Собрать зелье');stats.brews++;
      assert.equal(await ev('potionCount(labRecipe)'),n+1);return;
     }
    }
    throw Error('production cycle '+id);
  };
  const craftOrder=async()=>{
   for(let i=0;i<7;i++){
    const need=await ev('orderItems(orders[orderSelected]).find(x=>potionCount(x.id)<x.quantity)');
    if(!need)return;
    if(await ev('Object.hasOwn(essenceRecipes,"'+need.id+'")')){
      await hit('К кубу');
      for(let j=0;j<7;j++){
       const target=await ev('essenceRecipes[distillRecipe].inputs.find(x=>distillInputCount(x)<distillQuantity)');
       if(!target)break;
       await hit('К рецепту: '+await ev('potionData["'+target+'"].name'));await brew(target);await hit('Назад');
      }
      await hit('Перегнать');await waitTool('distillBatch.end');await hit('*Собрать эссенци','К заказам');stats.distills++;
    }else{
     await hit('К рецепту');await brew(need.id);await hit('К заказам');
    }
   }
   throw Error('failed to fill');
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
   let fairChosen=false;
   for(let i=0;i<45;i++){
    if(await ev('fairProject.delivered===2'))break;
    if(await btn('Позже').isVisible()){await shot('invite');await click('Позже')}
    const [rep,state,hasFair]=await ev('[reputation(),orderProgress(),!!view.querySelector("button[aria-label=\\"Лунная ярмарка\\"]")]');
    if(!fairChosen&&hasFair&&state>=(route==='warm'?22:26)){
      await click('Лунная ярмарка');await shot('pick');await click(route==='warm'?/Выбрать маршрут «Тёплый/:/Выбрать маршрут «Защита/);fairChosen=true;
    }
    let order=await ev(`(()=>{const slot=orders.findIndex(o=>o.goal||orderItems(o).some(x=>x.id!=='tea'&&!completedPotionOrders.has(x.id)));const index=slot<0?2:slot;
      const o=orders[index];return {index,items:orderItems(o),name:o.customer,goal:o.goal,available:orders.map(o=>o.id)};})()`);
    console.log(w,'rep',rep,'effective',state,order.goal||'normal',order.items.map(x=>x.id+'x'+x.quantity).join('+'));
    await hit('*'+order.name+' · ');assert.equal(await ev('orderSelected'),order.index);
    await craftOrder();assert.equal(await ev('orderSelected'),order.index);
    if(order.goal==='fair')await shot('fair-'+await ev('fairProject.delivered'));
    await fulfill();
    if(i===4)await reload();
   }
   assert.equal(await ev('fairProject.delivered'),2);
   await reload();
   for(const event of (lea?['Сад','Огни']:['Огни','Сад'])){
    await click('После ярмарки');await shot('event-'+event);await click(new RegExp('Выбрать событие «'+event));await craftOrder();await fulfill();
   }
   assert(await ev('afterFair.completed.size===2&&distillCapacity()===3&&mirrorUnlocked()'));
   await click('Ночной рейс');await click(night==='boat'?'Зажечь маяки':'Провести лодку');await click('Ночной рейс');await click(night==='boat'?'Провести лодку':'Зажечь маяки');await reload();
   await hit('*Торговец Савва · '+(night==='boat'?'Ночной взгляд':'Эссенция лунного света'));await craftOrder();await shot('voyage');await fulfill();
   assert(await ev('afterFair.sailed'));
   await click('Шкатулка');await click('К котлу');await shot('legacy');await brew('legacy');await click('К заказам');await click('Шкатулка');await click('Выпить');
   await click('Закрыть');await reload();await click('Шкатулка');await click('Создать ключ');await click('Открыть');await shot('end');await click('Закрыть');
   await reload();await click('Эпилог');await click('Закрыть');await click('Заказы Саввы');await shot('dock');
   assert.deepEqual(await ev('[afterFair.master,potionCount("legacy"),afterFair.legacyStage]'),[true,0,3]);
   assert.deepEqual(errors,[]);
   console.log('PASS',w,route,night,stats,await ev('[completedOrders,reputation(),coins]'));
  }catch(e){console.error(action,errors,await ev('[page,labMode,labRecipe,orderSelected,orders]'),await p.locator('body').innerText());await shot('failed');throw e}
  finally{await c.close()}
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
