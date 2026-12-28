'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

// Compare ideal sustained throughput with a shared pool of garden beds, one
// cauldron, mortar and distiller. Workloads of different tools can overlap;
// work on the same tool cannot. Shop costs include all recursive inputs,
// with real rounding per three-recipe bulk purchase in the upgraded scenario.
const scenarios=[
  {name:'3 basic beds',beds:3,soil:0,water:1,speed:1,cap:1,gcap:3,dcap:1,deal:1,bulk:false},
  {name:'6 basic beds',beds:6,soil:0,water:1,speed:1,cap:1,gcap:3,dcap:1,deal:1,bulk:false},
  {name:'6 fully upgraded beds',beds:6,soil:2,water:.7,speed:.7,cap:3,gcap:6,dcap:3,deal:1.2,bulk:true}
];
const expected={tea:9,sun:22,dream:24,wind:22,cat:30,forest:24,echo:38,spring:44,rainbow:58,animal:48,weather:44,mighty:56,bloom:56,letter:64,night:68,precise:70,winter_warmth:36,underwater_breath:58,stone_skin:56,fire_ward:56,healing_draught:84,sight:150,ethereal:120,breath:155,lucid:135,legacy:465};
function workload(catalog,id,o,n=1,m={grow:0,brew:0,grind:0,distill:0,shop:{}}){
  const {crops,shop,grind,essence,recipes,seconds}=catalog;
  if(Object.hasOwn(crops,id)) m.grow += n*crops[id]*o.water/(o.beds*((id==='mintleaf'?3:2)+o.soil));
  else if(Object.hasOwn(shop,id)) m.shop[id]=(m.shop[id]||0)+n;
  else if(Object.hasOwn(grind,id)){m.grind+=20*n/o.gcap;workload(catalog,grind[id],o,n,m)}
  else if(Object.hasOwn(essence,id)){m.distill+=25*n/o.dcap;essence[id].forEach(i=>workload(catalog,i,o,n,m))}
  else if(Object.hasOwn(recipes,id)){m.brew+=n*seconds[id]*o.speed/o.cap;Object.entries(recipes[id]).forEach(([i,k])=>workload(catalog,i,o,n*k,m))}
  else throw Error('Unknown ingredient: '+id);
  return m;
}
function rate(catalog,id,o){
  const work=workload(catalog,id,o);
  if(id==='tea')workload(catalog,'mintleaf',o,5,work);
  const {shop,...times}=work;
  const spend=Object.entries(shop).reduce((total,[ingredient,n])=>{
    const unit=catalog.shop[ingredient];
    return total+(o.bulk?Math.ceil(unit*n*3*.9)/3:unit*n);
  },0);
  return (Math.round(catalog.rewards[id]*o.deal)-spend)*60/Math.max(...Object.values(times));
}
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  for(const name of (process.argv.slice(2).length?process.argv.slice(2):['prototype.html','prototype-stocked.html','prototype-unlocked.html'])){
   const file=path.resolve(process.cwd(),name);
   assert(fs.existsSync(file),file);
   const context=await browser.newContext({offline:true});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(err.message));
   try{
    await page.goto(pathToFileURL(file).href);
    const catalog=await page.evaluate(()=>{
      const teaOrder={id:'tea',quantity:1};
      const opening=[];
      upgradeLevels={}; // independent browser; no persistent slot is launched
      for(let i=0;i<5;i++){completedOrders=i;opening.push(orderReward(teaOrder))}
      completedOrders=30;legacyProgress=30;
      for(const id of Object.keys(potionData))completedPotionOrders.add(id);
      const actual=[];
      for(let level=0;level<dealBonus.length;level++){
        upgradeLevels.deals=level;
        const normal=orderReward({id:'rainbow',quantity:1}),
              mixed=orderReward({type:'mixed',items:[{id:'rainbow',quantity:1},{id:'cat',quantity:1}]}),
              large=orderReward({type:'large',id:'rainbow',quantity:3});
        actual.push({bonus:dealBonus[level],normal,mixed,large});
      }
      return {crops:Object.fromEntries(plants.map(p=>[p.id,p.seconds])),
        shop:Object.fromEntries(shopItems.map(p=>[p.id,p.price])),
        grind:Object.fromEntries(Object.entries(grindRecipes).map(([id,p])=>[p.id,id])),
        essence:Object.fromEntries(Object.entries(essenceRecipes).map(([id,p])=>[id,p.inputs])),
        recipes:recipeCosts,seconds:brewSeconds,rewards:potionRewards,opening,actual};
    });
    assert.deepEqual(errors,[],name);
    assert.deepEqual(catalog.rewards,expected,name+' reward table');
    // Keep all four initial tea deliveries and fallback tea cashflow intact.
    assert.deepEqual(catalog.opening,[15,15,9,9,9],name);
    for(const {bonus,normal,mixed,large} of catalog.actual){
      assert.equal(normal,Math.round(expected.rainbow*(100+bonus)/100));
      assert.equal(mixed,Math.round((expected.rainbow+expected.cat)*1.15*(100+bonus)/100));
      assert.equal(large,Math.round(expected.rainbow*3*1.10*(100+bonus)/100));
    }
    for(const scenario of scenarios){
      const teaRate=rate(catalog,'tea',scenario);
      const potions=Object.keys(catalog.rewards).filter(id=>id!=='tea').map(id=>[id,rate(catalog,id,scenario)]);
      const minimum=potions.sort((a,b)=>a[1]-b[1])[0];
      assert(minimum[1]>=1.10*teaRate-1e-10,`${name} ${scenario.name}: ${minimum[0]} ${minimum[1]} vs tea ${teaRate}`);
      console.log(name,scenario.name,'PASS',`tea=${teaRate.toFixed(1)}`,`weakest=${minimum[0]}:${minimum[1].toFixed(1)}`);
    }
   }finally{await context.close()}
  }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exit(1)});
