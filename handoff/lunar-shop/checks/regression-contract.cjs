'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const data = require('../UNITY-DATA.json');
const read = file => fs.readFileSync(file, 'utf8');
const errors = [], checked = new Set();
const atlas = read(path.join(root,'ASSETS.md'));
const repo = path.resolve(root, '../..');
function verify(base, link) {
  if (/^(https?:|mailto:)/.test(link)) return;
  const [name, fragment] = decodeURIComponent(link).split('#');
  const target = name ? path.resolve(path.dirname(base),name) : base;
  if (checked.has(target+'#'+fragment)) return;
  checked.add(target+'#'+fragment);
  for (let part=target;part!==repo;part=path.dirname(part)) {
    if (path.dirname(part)===part || !fs.existsSync(part) ||
        !fs.readdirSync(path.dirname(part)).includes(path.basename(part))) {
      errors.push(path.basename(base)+' → '+link);
      return;
    }
  }
  if (fragment && target.endsWith('.md')) {
    const slugs = [...read(target).matchAll(/^#+ (.+)$/gm)].map(m=>m[1].trim().toLowerCase()
      .replace(/[^\p{L}\d_ -]/gu,'').replaceAll(' ','-'));
    if (!slugs.includes(fragment)) errors.push(link);
  }
}
const main = path.join(repo,'README.md');
for(const doc of [...fs.readdirSync(root).filter(n=>n.endsWith('.md')).map(n=>path.join(root,n)),main]) {
  if (doc===main && !fs.existsSync(main)) continue;
  for(const [,bracket,bare] of read(doc).matchAll(/\]\((?:<([^>]+)>|([^)\n]+))\)/g)) verify(doc,bracket||bare);
}
function assets(obj){
  if(typeof obj==='string' && /\.(png|svg)$/i.test(obj)){
    verify(path.join(root,'UNITY-DATA.json'),obj);
    assert.ok(atlas.includes(obj),'Добавьте в карту спрайтов '+obj);
  }
  if(obj && typeof obj==='object') Object.values(obj).forEach(assets);
}
assets(data);
assert.deepEqual(errors,[],'Недоступные ссылки или неверный регистр пути');
const {crops,shopItems,grinding,potions,essences,groups,newGames,orders,upgrades}=data;
const {commissions,essenceRewards,commissioningMargin}=data;
assert.ok(Array.isArray(commissions),'В UNITY-DATA.json нет списка поручений. Обновите каталог через checks/export-data.cjs');
const gatesByReputation=Array.from({length:12},(_,i)=>8+2*i);
assert.deepEqual(commissions.map(c=>c.gate),[...gatesByReputation,...Array(8).fill(null)]);
assert.equal(new Set(commissions.map(c=>c.id)).size,commissions.length,'Повторяется ID поручения');
assert.ok(Number.isInteger(commissioningMargin),'Маржа поручений задаётся целым процентом');
const essenceIds=new Set(essences.recipes.map(recipe=>recipe.id));
assert.deepEqual(new Set(Object.keys(essenceRewards)),essenceIds,'Цены всех эссенций');
for (const [id,reward] of Object.entries(essenceRewards)) assert.ok(Number.isInteger(reward)&&reward>0,id);
const lateItems=new Set();
for(const entry of commissions){
  for(const key of ['id','title','customer','story']){
    assert.ok(typeof entry[key]==='string'&&entry[key].trim(),entry.id+' → '+key);
  }
  assert.ok(Array.isArray(entry.items)&&entry.items.length,entry.id);
  assert.equal(new Set(entry.items.map(x=>x.id)).size,entry.items.length,entry.id+' → повтор позиции');
  for(const {id,quantity} of entry.items){
    const label=entry.id+' → '+id;
    assert.ok(Number.isInteger(quantity)&&quantity>=1&&quantity<=3,label);
    const potion=potions.find(p=>p.id===id);
    assert.ok((potion&&potion.id!=='legacy')||essenceIds.has(id),label);
    if(entry.gate===null) lateItems.add(id);
    else assert.ok(potion&&potion.storyGate===null&&potion.requiredProgress<entry.gate,label);
  }
}
for(const potion of potions.filter(p=>p.group==='higher'&&p.id!=='legacy')){
  assert.ok(lateItems.has(potion.id),'Пропущено зелье высшей алхимии → '+potion.id);
}
assert.ok([...essenceIds].some(id=>lateItems.has(id)),'В поздних поручениях нет эссенций');
const raw = new Map([...crops,...shopItems].map(x=>[x.id,x.requiredProgress]));
for(const step of grinding){
  assert.equal(raw.get(step.inputId),step.requiredProgress,step.outputId);
  raw.set(step.outputId,step.requiredProgress);
}
const ids=new Set([...raw.keys(),...potions.map(x=>x.id),...essences.recipes.map(x=>x.id)]);
assert.equal(ids.size,49);
assert.equal(groups.length,6);
assert.equal(upgrades.flatMap(g=>g.items).length,17);
for(const item of upgrades.flatMap(g=>g.items)){
  assert.equal(item.pricesByLevel.length,item.effectsByLevel.length);
  assert.equal(newGames.unlocked.upgradeLevels[item.id],item.pricesByLevel.length,item.id);
}
for (const [mode,game] of Object.entries(newGames)){
  assert.equal(game.commissionIndex,mode==='unlocked'?gatesByReputation.length:0,mode);
  const all={...game.ingredients,...game.products};
  assert.deepEqual(new Set(Object.keys(all)),ids,mode);
  assert.ok(Object.values(all).every(n=>n===(mode==='standard'?0:99)),mode);
  assert.deepEqual(new Set(game.availablePotionIds),mode==='unlocked'?new Set(potions.map(p=>p.id)):new Set(['tea']));
}
assert.equal(orders.introOrderCount,4);
assert.deepEqual(orders.introBaseRewards,[15,15,9,9]);
for(const potion of potions){
  assert.ok(groups.some(g=>g.id===potion.group));
  const higher=potion.group==='higher';
  assert.equal(potion.storyGate,higher?(potion.id==='legacy'?'voyageComplete':'fairComplete'):null);
  assert.equal(potion.requiredProgress===null,higher);
  assert.equal(potion.regularOrder,potion.id!=='legacy');
  for(const [id,n] of Object.entries(potion.ingredients)){
    assert.ok(Number.isInteger(n)&&n>0);
    if(raw.has(id)) assert.ok(raw.get(id)<=(higher?30:potion.requiredProgress),potion.id+' → '+id);
    else assert.ok(higher && essences.recipes.some(x=>x.id===id),potion.id+' → '+id);
  }
}
for(const recipe of essences.recipes) {
  assert.equal(new Set(recipe.inputPotionIds).size,2);
  assert.ok(recipe.inputPotionIds.every(id=>potions.some(p=>p.id===id&&p.storyGate===null)));
}
for(const goal of data.keyDeliveries){
  assert.ok(goal.acceptedPotionIds.some(id=>potions.some(p=>p.id===id&&!p.storyGate&&p.requiredProgress<=goal.offerFromProgress)));
}
console.log('PASS',checked.size,'ссылок и путей, 49 предметов, зависимости рецептов, 20 поручений, 17 улучшений, 3 старта');

// Check the public data contract against the game, including intermediate states
// not present in the three starting presets. Isolate each check from player saves.
async function checkGates(){
  const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
  const {pathToFileURL}=require('node:url');
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try{
    const page=await browser.newPage({offline:true});
    const exceptions=[];
    page.on('pageerror',err=>exceptions.push(err.message));
    await page.goto(pathToFileURL(path.join(root,data.sourceFiles.standard.file)).href);
    const catalog=await page.evaluate(()=>({commissions,essenceRewards,commissioningMargin}));
    assert.deepEqual(catalog,{commissions,essenceRewards,commissioningMargin});
    const observed=await page.evaluate(()=>{
      const teaPrices=Array.from({length:4},(_,i)=>{
        completedOrders=i;
        return orderReward({id:'tea',quantity:1});
      });
      const gates=[];
      for(let points=0;points<=30;points++){
        commissionIndex=commissions.filter(c=>c.gate!==null&&c.gate<=points).length;
        completedOrders=points;
        legacyProgress=points;
        reputationBase=points;
        completedPotionOrders.clear();
        for(const goal of progressionGoals)if(points>=goal.orders)completedPotionOrders.add(goal.recipes[0]);
        reputationBase-=newPotionPoints*differentPotionCount();
        const row=()=>({progress:orderProgress(),fair:fairAvailable(),ids:Object.keys(potionData).filter(potionRecipeOpen)});
        gates.push(row());
        if(points===30){
          fairProject.route='warm';fairProject.delivered=1;gates.push(row());
          fairProject.delivered=2;gates.push(row());
          commissionIndex=commissions.length;
          afterFair.sailed=true;gates.push(row());
        }
      }
      const prices=Object.values(fairRoutes).map(route=>route.deliveries.map((set,fairStage)=>
        orderReward({goal:'fair',fairStage,type:'mixed',id:set[0],items:set.map(id=>({id,quantity:1}))})));
      return {teaPrices,gates,prices};
    });
    assert.deepEqual(observed.teaPrices,data.orders.introBaseRewards);
    assert.deepEqual(observed.prices,[[112,238],[176,261]]);
    for (const [step,row] of observed.gates.entries()){
      const p=Math.min(30,step);
      assert.equal(row.progress,p);
      assert.equal(row.fair,p>=22);
      const expected=potions.filter(x=>x.storyGate==='voyageComplete'?step>=33:
        x.storyGate==='fairComplete'?step>=32:x.requiredProgress<=p);
      assert.deepEqual(row.ids,expected.map(x=>x.id),'Условия открытия на этапе '+step);
    }
    await page.reload();
    await checkCommissions(page);
    assert.deepEqual(exceptions,[]);
    console.log('PASS',observed.gates.length,'этапа каталога, цены вступления и обоих путей ярмарки');
  }finally{await browser.close()}
}
async function checkCommissions(page){
  // Isolate each reputation threshold from the three independent key deliveries.
  const result=await page.evaluate(()=>{
    const rows=[];
    function board(points){
      orders=[];
      completedOrders=points;
      completedPotionOrders.clear();
      for(const goal of progressionGoals)if(goal.offerAt<=points)completedPotionOrders.add(goal.recipes[0]);
      reputationBase=points-newPotionPoints*differentPotionCount();
      ensureOrders();
    }
    for(const entry of commissions){
      const check=(ok,message)=>{if(!ok)throw Error(entry.id+' → '+message)};
      if(entry.gate!==null){
        board(entry.gate-1);
        check(!orders.some(o=>o.goal==='commission'),'поручение появилось раньше порога');
        board(entry.gate);
        check(orderProgress()===entry.gate-1,'преждевременное открытие рецептов');
      }else if(!fairProject.delivered){
        fairProject.route='warm';fairProject.delivered=2;
        afterFair.completed.add('crossing');
        board(30);
        check(!orders.some(o=>o.goal==='commission'),'поручение появилось до помощи Лее');
        afterFair.completed.add('orchard');
        board(30);
      }
      const order=orders[1];
      check(order?.goal==='commission'&&order.commission===entry.id,'неверное поручение во втором слоте');
      check(entry.items.every(({id})=>Object.hasOwn(essenceRecipes,id)?fairProject.delivered===2:potionRecipeOpen(id)),
        'недоступный рецепт в поручении');
      check(!nightAvailable()&&!isOrderReplaceable(1,order),'рейс или замена доступны досрочно');
      const index=rows.length;
      check(commissionIndex===index&&slotSnapshot(Date.now()).commissionIndex===index,'счётчик до сдачи');
      const before=coins,reward=orderReward(order);
      check(Number.isInteger(reward)&&reward>0,'награда');
      for(const {id,quantity} of entry.items){
        if(id==='tea')tea=quantity;else potionStock[id]=quantity;
      }
      check(fulfillOrder(1,order)&&!fulfillOrder(1,order),'повторная сдача');
      check(coins===before+reward&&entry.items.every(item=>potionCount(item.id)===0),'оплата или списание');
      check(commissionIndex===index+1&&slotSnapshot(Date.now()).commissionIndex===index+1,'счётчик после сдачи');
      if(entry.gate!==null)check(orderProgress()>=entry.gate,'порог не снят');
      rows.push(order);
    }
    return {rows,night:nightAvailable()};
  });
  for(const [index,entry] of commissions.entries()){
    const {id,quantity,type,customer,goal,commission,items}=result.rows[index];
    assert.deepEqual({id,quantity,type,customer,goal,commission,items},{
      id:entry.items[0].id,quantity:1,type:'mixed',customer:entry.customer,
      goal:'commission',commission:entry.id,items:entry.items,
    },entry.id);
  }
  assert.equal(result.night,true,'После всех поручений доступен «Ночной рейс»');
  console.log('PASS',result.rows.length,'поручений, состав, разовая сдача, сохранение счётчика и доступ к рейсу');
}
checkGates().catch(error=>{console.error(error);process.exitCode=1});
