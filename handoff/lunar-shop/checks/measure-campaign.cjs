// Из handoff/lunar-shop: node checks/measure-campaign.cjs 50
// Добавьте --json для сохранения подробных результатов в tmp/campaign-metrics.json.
// Оценка по игровым таймерам и затратам на действия. Не измеряет время живого игрока.
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE||'playwright');

async function main() {
  const args = process.argv.slice(2);
  const n = Number(args.find(a => !a.startsWith('--')) ?? 50);
  if (!Number.isSafeInteger(n) || n < 1) throw Error('Expected a positive seed count');
  const html = path.resolve(__dirname,'..','prototype.html');
  const source = fs.readFileSync(html);
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page = await browser.newPage({offline:true,viewport:{width:1920,height:1080}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(pathToFileURL(html).href);
    const all = await page.evaluate(simulate, {n});
    if (errors.length) throw Error(errors.slice(0,3).join('\n'));
    if (!source.equals(fs.readFileSync(html))) throw Error('HTML changed during simulation. Re-run on the final build.');

    if (args.includes('--json')) {
      fs.mkdirSync('tmp',{recursive:true});
      fs.writeFileSync('tmp/campaign-metrics.json',JSON.stringify(all));
    }
    report(all);
  } finally { await browser.close(); }
}

function report(rows) {
  const median = values => {
    const a=values.sort((a,b)=>a-b);
    return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
  };
  const groups = {};
  for(const r of rows)(groups[[r.mode,r.plan,r.delay].join('/')]??=[]).push(r);
  console.log('Sessions',rows.length,'Simulated time, median per strategy');
  console.table(Object.entries(groups).map(([strategy,a])=>{
    const mid=k=>median(a.map(r=>r[k]));
    return {strategy,n:a.length,minutes:+(mid('total')/60).toFixed(2),
      in90to120:a.filter(r=>r.total>=5400&&r.total<=7200).length,
      actions:mid('actions'),orders:mid('orders'),income:mid('income'),shops:mid('shops'),
      development:median(a.map(r=>r.up+r.plot)),coins:mid('coins'),
      dealsNet:median(a.map(r=>r.dealsEarned-r.dealsSpent)),
      bulkNet:median(a.map(r=>r.bulkSaved-r.bulkSpent))};
  }));
}

function simulate({n}) {
  if (legacySaveKey!=='lunar-shop:standard:v1'||activeSlot) throw Error('Expected a clean standard profile');
  const entries=commissions;
  if ((entries.length!==20 || new Set(entries.map(c=>c.id)).size!==20 ||
      entries.some((c,i)=>c.gate!==(i<12?8+i*2:null)||c.items.length<2||c.items.length>3||
        c.items.some(x=>!Number.isInteger(x.quantity)||x.quantity<1||x.quantity>3)))) {
    throw Error('Expected 12 commissions at 8…30 and 8 post-fair commissions, 2–3 items each, 1–3 units per item');
  }
  const results=[],baseT=1790000000000;
  let time=baseT;
  Date.now=()=>time;
  notice=()=>{};
  const P=Object.fromEntries(plants.map(x=>[x.id,x]));
  const S=Object.fromEntries(shopItems.map(x=>[x.id,x]));
  const G=Object.fromEntries(Object.entries(grindRecipes).map(([id,o])=>[o.id,id]));
  const U=Object.fromEntries(Object.values(upgradeCatalog).flatMap(x=>x.items).map(x=>[x.id,x]));
  const highIds=masterRecipes.map(([id])=>id).filter(id=>id!=='legacy');
  const plans={
    none:[],
    early:['bed','soil','watering','speed'],
    speed:['speed','speed','soil','speed','capacity','speed','bed','watering'],
    upgrade:['bed','soil','watering','capacity','speed','bed','watering','speed','capacity','speed','watering','speed','watering'],
    active:['bed','deals','soil','watering','bulk','capacity','speed','deals','bed',
      'speed','watering','deals','capacity','deals','speed','watering','bed','deals',
      'soil','speed','watering','speed','watering']
  };
  // 18 сценариев с разными покупками, стратегиями посадки и скоростью действий.
  const groups=[
    ['parallel','none',0],['parallel','upgrade',0],['reserve','upgrade',0],
    ['parallel','upgrade',1],['reserve','upgrade',1],['reserve','upgrade',2],
    ['parallel','none',1],['reserve','none',0],['reserve','none',1],
    ['parallel','none',2],['parallel','upgrade',2],['reserve','early',1],
    ['parallel','early',1],['reserve','speed',1],['reserve','speed',0],
    ['reserve','active',0],['reserve','active',1],['reserve','active',2]
  ];
  const add=(m,key,x)=>m[key]=(m[key]||0)+x;
  const spare={mintleaf:6,moon_lavender:6,sunflower:5,mist_berry:7,spring_root:4,whispering_fern:6,stoneflower:2};
  const idle=()=>!boiling&&!brewReady&&!activeGrind&&!distillBatch&&!distillReady&&
    ![brewQueue,finishedBrews,grindQueue,finishedGrinds,distillQueue,finishedDistills].some(a=>a.length);
  for (const [mode,plan,delay] of groups)
  for (const fair of ['warm','caravan']) for (const voyage of ['boat','beacons']) for (let seed=1;seed<=n;seed++) {
    let rd=seed*113;
    Math.random=()=>((rd=Math.imul(rd,1664525)+1013904223)>>>0)/4294967296;
    time=baseT;
    function must(v,m) {
      if (!v) throw Error([mode,plan,delay,seed,fair,voyage,'order',completedOrders,
        'coins',coins,'progress',orderProgress(),'commission',commissionIndex,m].join(' '));
    }
    must(idle(),'unfinished production carried over');
    commissionIndex=0;
    coins=15;stock=tea=completedOrders=legacyProgress=0;reputationBase=introOrderCount;
    completedPotionOrders.clear();orders=[];orderSelected=0;pendingRecipeUnlocks.clear();
    cropStock={};potionStock={};purchasedIngredients={};upgradeLevels={};
    for (const id in groundStock) groundStock[id]=0;
    for (const id in mirrorStock) delete mirrorStock[id];
    Object.assign(fairProject,{route:null,delivered:0});
    Object.assign(afterFair,{route:null,done:false,completed:new Set(),used:new Set(),practiced:new Set(),
      offers:[],boost:null,sailed:false,master:false,voyage:null,legacyStage:0});
    beds.splice(0,beds.length,...Array.from({length:6},(_,i)=>({state:i<3?'empty':'locked'})));
    const r={mode,plan,delay,seed,fair,voyage,shops:0,bulk:0,plot:0,up:0,brew:0,grind:0,cube:0,
      harvest:0,income:0,actions:0,brews:0,lowest:999,lateReg:0,deal1:0,deal2:0,deal3:0,deal4:0,deal5:0,
      transactions:0,high:0,late:0,visits:[],buyN:0,regularIncome:0,regularOrders:0,
      commissions:0,commissionIncome:0,commissionCosts:0,commissionTimes:[],highById:{},
      bulkSaved:0,bulkSpent:0,dealsEarned:0,dealsSpent:0,trade:[],rescueTea:0};
    const sec=()=>(time-baseT)/1000;
    const purchased={};
    function wait(ms) {time+=ms;advanceProduction(time,true);}
    function cost(steps,think=0) {r.actions+=steps;wait((steps+think)*1000*delay);}
    function buy() {
      for (const a of plans[plan].slice(r.buyN)) {
        const idx=beds.findIndex(x=>x.state==='locked');
        const level=(upgradeLevels[a]||0)+1;
        const price=a==='bed'?bedPrices[idx]:U[a].prices[level-1];
        must(Number.isFinite(price)&&price>0,'bad upgrade '+a);
        if (U[a]?.lockedAt>orderProgress()||coins-price<(completedOrders<7?18:fairProject.delivered===2?150:95)||afterFair.sailed) break;
        coins-=price;r.buyN++;
        if (a==='bed') {beds[idx].state='empty';r.plot+=price;}
        else {upgradeLevels[a]=level;r.up+=price;}
        if (a==='deals'||a==='bulk') {
          r[a+'Spent']+=price;
          r.trade.push({id:a,level,price,at:sec(),order:completedOrders,earned:0,paidAt:null,paidOrder:null});
        }
        cost(5,3);
      }
    }
    function credit(t,value) {
      t.earned+=value;
      if (t.earned>=t.price&&t.paidAt===null) {t.paidAt=sec();t.paidOrder=completedOrders+1;}
    }
    function collect() {
      do {
        for (const bed of beds) if (bed.state==='ready') {harvestBed(bed,time);r.harvest++;cost(1);}
        if (brewReady) {collectBrews(true);cost(2);}
        if (!activeGrind&&finishedGrinds.length) {collectGroundIngredients(true);cost(2);}
        if (distillReady) {collectDistillation();cost(2);}
      } while (beds.some(b=>b.state==='ready')||brewReady||finishedGrinds.length||distillReady);
    }
    function plant(id) {
      const bed=beds.find(x=>x.state==='empty');
      must(bed&&P[id]&&P[id].orders<=orderProgress(),'plant '+id);
      cost(2);startPlanting(bed,P[id],time);
    }
    function shop(id,q) {
      const before=coins,have=ingredientCount(id),item=S[id],quote=ingredientCost(item,q);
      must(buyIngredient(item,q)&&coins===before-quote&&ingredientCount(id)===have+q,'buy '+id+' '+q);
      add(purchased,id,q);r.transactions++;r.shops+=quote;r.lowest=Math.min(r.lowest,coins);
      const saved=item.price*q-quote;
      r.bulk+=q>=3?Math.floor(item.price*q/10):0;
      r.bulkSaved+=saved;
      if (saved) credit(r.trade.find(t=>t.id==='bulk'),saved);
      cost(3);
    }
    // Each unit of stock can satisfy exactly one edge in the recipe graph.
    // Build the bill once per order. A scheduled batch leaves the to-do list
    // immediately, even while its output is in progress or awaiting collection.
    function bill(items,leaves=0) {
      must(idle(),'started next order with a batch pending');
      const pots={},ess={},gr={},raw={},stockLeft={},wanted={};
      function requireItem(id,q) {
        must(Number.isSafeInteger(q)&&q>0,'invalid quantity '+id);
        if (P[id]||S[id]) {add(raw,id,q);return;}
        const have=stockLeft[id]??(G[id]?ingredientCount(id):potionCount(id));
        stockLeft[id]=Math.max(0,have-q);
        const missing=q-Math.min(q,have);
        if (!missing) return;
        if (G[id]) {
          const input=G[id];add(gr,input,missing);requireItem(input,missing);
        } else if (essenceRecipes[id]) {
          must(fairProject.delivered===2,'locked cube '+id);
          add(ess,id,missing);
          for (const src of essenceRecipes[id].inputs) requireItem(src,missing);
        } else {
          must(potionData[id]&&potionRecipeOpen(id),'locked or unknown potion '+id);
          add(pots,id,missing);
          for (const [src,num] of brewCosts(id,missing)) requireItem(src,num);
        }
      }
      for (const {id,quantity} of items) {add(wanted,id,quantity);requireItem(id,quantity);}
      if (leaves) requireItem('mintleaf',leaves);
      const purchases=[];
      let total=0;
      for (const [id,q] of Object.entries(raw)) {
        must((P[id]||S[id]).orders<=orderProgress(),'locked ingredient '+id);
        const diff=q-ingredientCount(id);
        if (S[id]&&diff>0) {purchases.push([id,diff]);total+=ingredientCost(S[id],diff);}
      }
      return {pots,ess,gr,raw,wanted,leaves,purchases,total};
    }
    function craft(job) {
      const {pots,ess,gr,raw,wanted,leaves,purchases,total}=job;
      must(coins>=total,'insufficient budget '+total);
      const cash=coins;
      function reserve(tasks,id,q,inputs,start) {
        const count=x=>potionData[x]?potionCount(x):ingredientCount(x);
        const before=inputs.map(([src])=>count(src));
        must(q>0&&tasks[id]>=q&&start(),'batch '+id+' × '+q);
        tasks[id]-=q;
        for (const [i,[src,num]] of inputs.entries()) {
          must(before[i]>=num&&count(src)===before[i]-num,'reservation '+src+' for '+id);
          if (P[src]||S[src]) {raw[src]-=num;must(raw[src]>=0,'excess '+src);}
        }
      }
      let shopping=true;
      for (let iteration=0;iteration<600;iteration++) {
        collect();
        if (idle()&&Object.entries(wanted).every(([id,q])=>potionCount(id)>=q)&&ingredientCount('mintleaf')>=leaves) {
          must([pots,ess,gr].every(m=>Object.values(m).every(x=>x===0)),'unstarted batches');
          must(cash-coins===total,'unexpected purchases');
          return;
        }
        let started=false;
        if (!distillBatch&&!distillReady) for (const [id,count] of Object.entries(ess)) {
          const q=Math.min(distillCapacity(),count);
          if (!q||!essenceRecipes[id].inputs.every(src=>potionCount(src)>=q)) continue;
          cost(4);
          reserve(ess,id,q,essenceRecipes[id].inputs.map(x=>[x,q]),()=>startDistillation(id,q));
          r.cube+=distillDuration/1000;started=true;break;
        }
        if (started) continue;
        if (shopping) {
          for (const [id,q] of purchases) {shop(id,q);started=true;}
          shopping=false;
        }
        if (!activeGrind&&!finishedGrinds.length) for (const [id,count] of Object.entries(gr)) {
          const q=Math.min(mortarCapacity(),count);
          if (!q||ingredientCount(id)<q) continue;
          cost(3);reserve(gr,id,q,[[id,q]],()=>scheduleGrind(id,q));
          r.grind+=(grindingEnd-time)/1000;started=true;break;
        }
        if (!boiling&&!brewReady) for (const [id,count] of Object.entries(pots)) {
          const q=Math.min(brewCapacity(),count);
          if (!q) continue;
          const inputs=brewCosts(id,q);
          if (!inputs.every(([src,num])=>ingredientCount(src)>=num)) continue;
          cost(4);reserve(pots,id,q,inputs,()=>scheduleBrew(id,q));
          r.brew+=brewDuration/1000;r.brews++;
          if (highIds.includes(id)) {r.high+=q;add(r.highById,id,q);}
          started=true;break;
        }
        const outstanding=id=>beds.filter(b=>b.plant===id&&['growing','ready'].includes(b.state)).length*harvestAmount(id)+ingredientCount(id);
        const open=plants.filter(x=>x.orders<=orderProgress()).sort((a,b)=>b.seconds-a.seconds);
        for (const x of open) while (beds.some(b=>b.state==='empty')&&outstanding(x.id)<(raw[x.id]||0)) {plant(x.id);started=true;}
        if (mode==='reserve') while (beds.some(b=>b.state==='empty')) {
          const choices=open.filter(x=>outstanding(x.id)<spare[x.id]);
          if (!choices.length) break;
          choices.sort((a,b)=>outstanding(a.id)/spare[a.id]-outstanding(b.id)/spare[b.id]);
          plant(choices[0].id);started=true;
        }
        if (started||beds.some(b=>b.state==='ready')||brewReady||finishedGrinds.length||distillReady) continue;
        const t=Math.min(boiling?brewEnd:Infinity,activeGrind?grindingEnd:Infinity,distillBatch?.end||Infinity,
          ...beds.filter(b=>b.state==='growing').map(b=>b.end));
        if (!Number.isFinite(t)) throw Error('Stalled '+JSON.stringify({job,mode,plan,delay,seed,fair,voyage,completedOrders}));
        wait(Math.max(0,t-time));
      }
      throw Error('Production loop exceeded '+JSON.stringify(job));
    }
    // Compare each level against the previous one on the same board. Restore
    // the paid level before using the actual game function for the delivery.
    function rewards(o) {
      const saved=upgradeLevels.deals;
      const payouts=[];
      try {
        for (let level=0;level<=5;level++) {
          upgradeLevels.deals=level;payouts.push(orderReward(o));
        }
      } finally {
        if (saved===undefined) delete upgradeLevels.deals;else upgradeLevels.deals=saved;
      }
      if (completedOrders>=introOrderCount) for (let i=1;i<=5;i++) r['deal'+i]+=payouts[i]-payouts[0];
      for (const t of r.trade) if (t.id==='deals') credit(t,payouts[t.level]-payouts[t.level-1]);
      const actual=payouts[saved||0];
      r.dealsEarned+=actual-payouts[0];
      must(Number.isSafeInteger(actual)&&actual>0,'reward '+o.id);
      return actual;
    }
    cost(4,5);
    for (let turn=0;turn<150&&!afterFair.sailed;turn++) {
      ensureOrders();
      if (fairProject.delivered===0&&!fairProject.route&&fairRoutes[fair].deliveries[0].every(potionRecipeOpen)) {
        fairProject.route=fair;syncProgressOrder();cost(2,8);
      }
      if (fairProject.delivered===2&&afterFair.completed.size<2&&!orders[1]?.goal) {
        afterFair.route=afterFair.completed.has('crossing')?'orchard':'crossing';
        afterFair.done=false;syncAfterFairOrder();cost(2,7);
      }
      if (nightAvailable()&&!afterFair.voyage) {afterFair.voyage=voyage;syncAfterFairOrder();cost(2,6);}
      const valuable=o=>o.goal||orderItems(o).some(x=>x.id!=='tea'&&!completedPotionOrders.has(x.id));
      let slot=inTeaIntro()?0:orders.findIndex(valuable);
      if (slot<0) slot=2;
      let o=orders[slot];
      must(o,'missing order '+slot);
      if (o.goal==='commission') {
        const c=entries[r.commissions];
        must(slot===1&&c&&c.id===o.commission&&commissionIndex===r.commissions&&
          c.items.length===o.items.length&&c.items.every(({id,quantity},i)=>id===o.items[i].id&&quantity===o.items[i].quantity),
          'unexpected commission '+o.commission);
      }
      let job=bill(orderItems(o),teaOrderLeaves(o));
      const rescue=job.total>coins;
      if (rescue) {
        // The repeat tea consumes five additional leaves. Never inject money
        // or consume inputs for an order that cannot be financed.
        slot=0;o=orders[0];
        must(!inTeaIntro()&&o.id==='tea'&&teaOrderLeaves(o)===5,'no cash fallback');
        job=bill(orderItems(o),teaOrderLeaves(o));r.rescueTea++;
      }
      if (fairProject.delivered===2&&!o.goal) r.lateReg++;
      if (fairProject.delivered===2) r.late++;
      r.visits.push(o.commission||o.goal||o.id);
      const payout=rewards(o),start=sec(),wasIntro=inTeaIntro();
      cost(4,6);craft(job);cost(2);
      const before=coins,prior=completedOrders;
      must(orders[slot]===o&&orderReady(o),'stale order '+o.id);
      must(fulfillOrder(slot,o)&&completedOrders===prior+1&&coins===before+payout,'delivery '+o.id);
      r.income+=payout;
      if (o.goal==='commission') {
        r.commissions++;r.commissionIncome+=payout;r.commissionCosts+=job.total;
        r.commissionTimes.push(sec()-start);
      } else if (!o.goal&&!wasIntro) {
        r.regularIncome+=payout;r.regularOrders++;
      }
      must(commissionIndex===r.commissions,'wrong index after '+o.id);
      // No stock of manufactured items was granted or left from earlier orders.
      // A duplicate nested craft or a missing consumption fails this assertion.
      must(!tea&&Object.values(potionStock).every(q=>q===0)&&Object.values(groundStock).every(q=>q===0)&&
        Object.values(purchasedIngredients).every(q=>q===0),'leftover crafted items or purchases after '+o.id);
      if (completedOrders===introOrderCount) r.intro=sec();
      if (orderProgress()>=12&&!r.mortar) r.mortar=sec();
      if (fairAvailable()&&!r.invite) r.invite=sec();
      if (fairProject.delivered===2&&!r.fairTime) {r.fairTime=sec();r.atFair=coins;r.early=completedOrders;}
      if (afterFair.completed.size===2&&!r.lea) {r.lea=sec();r.available=coins;}
      if (!rescue) buy();
    }
    must(afterFair.sailed&&r.commissions===entries.length,'unfinished campaign');
    must(highIds.every(id=>r.highById[id]>0),'missing higher potions');
    r.sailed=sec();
    craft(bill([{id:'legacy',quantity:1}]));
    cost(6,12);
    must(potionCount('legacy')===1&&legacyAvailable()&&idle(),'legacy');
    if (seed===1) {
      legacyDialog();
      for (const action of ['Выпить','Создать ключ','Открыть','Закрыть']) {
        const btn=[...document.querySelectorAll('.legacy-actions button')].find(x=>x.textContent===action);
        must(btn,'missing '+action);btn.click();
      }
      must(afterFair.master&&!potionCount('legacy'),'final dialog');
    }
    r.bulkMax=Object.entries(purchased).reduce((s,[id,q])=>s+(q>=3?Math.floor(q*S[id].price/10):0),0);
    r.total=sec();r.coins=coins;r.orders=completedOrders;r.rep=reputation();r.upgrades={...upgradeLevels};
    r.beds=beds.filter(b=>b.state!=='locked').length;
    r.dealsNet=r.dealsEarned-r.dealsSpent;r.bulkNet=r.bulkSaved-r.bulkSpent;
    must(coins===15+r.income-r.shops-r.up-r.plot&&coins>=0,'money balance');
    must(r.trade.reduce((s,t)=>s+t.earned,0)===r.dealsEarned+r.bulkSaved,'trade accounting');
    results.push(r);
  }
  return results;
}

main().catch(e=>{console.error(e);process.exitCode=1;});
