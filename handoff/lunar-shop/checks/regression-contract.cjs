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
console.log('PASS',checked.size,'ссылок и путей, 49 предметов, зависимости рецептов, 17 улучшений, 3 старта');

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
    const observed=await page.evaluate(()=>{
      const teaPrices=Array.from({length:4},(_,i)=>{
        completedOrders=i;
        return orderReward({id:'tea',quantity:1});
      });
      const gates=[];
      for(let points=0;points<=30;points++){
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
    assert.deepEqual(exceptions,[]);
    console.log('PASS',observed.gates.length,'этапа каталога, цены вступления и обоих путей ярмарки');
  }finally{await browser.close()}
}
checkGates().catch(error=>{console.error(error);process.exitCode=1});
