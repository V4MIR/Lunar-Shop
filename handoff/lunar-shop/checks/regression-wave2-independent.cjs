'use strict';
// A single isolated save is resumed between economy and story transitions.
// Assertions compare persistent game meaning, not transient focus, clocks, or object identity.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(process.argv[2]||'.');
const files=['prototype.html','prototype-stocked.html','prototype-unlocked.html'];
const evState=()=>({money:coins,leaves:stock,tea,reputation:orderProgress(),completed:completedOrders,commissionIndex,
 bottles:Object.fromEntries(Object.keys(potionStock).filter(k=>potionStock[k]).sort().map(k=>[k,potionStock[k]])),
 delivered:[...completedPotionOrders].sort(),board:orders.map(o=>[o.id,o.type||'normal',o.customer,o.goal||null,o.event||null,orderItems(o),orderReward(o),orderReady(o)]),
 fair:[fairProject.route,fairProject.delivered],late:[afterFair.route,afterFair.done,[...afterFair.completed].sort(),afterFair.voyage,afterFair.sailed,afterFair.legacyStage,afterFair.master,[...afterFair.used].sort(),[...afterFair.practiced].sort(),afterFair.offers.slice()],
 coil:distillCapacity(),mirror:mirrorUnlocked()});
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try {for(const [variant,file] of files.entries()){
  const c=await b.newContext({viewport:{width:1280,height:720},offline:true}),p=await c.newPage(),errors=[];
  p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(String(e)));
  const click=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first().click();
  const url=pathToFileURL(path.join(root,file)).href,ev=(f,...args)=>p.evaluate(f,...args);
  const resume=async()=>{await p.reload();await click('Продолжить');await p.waitForFunction(()=>activeSlot&&!slotOpening)};
  let reloads=0,nOrders=0;
  const checkpoint=async(tag)=>{assert(await ev(()=>saveGame()),tag+' save failed');const pre=await ev(evState);await resume();assert.deepEqual(await ev(evState),pre,file+' '+tag+' restart');reloads++};
  await p.goto(url);
  const fixture=JSON.parse(fs.readFileSync(path.join(root,'checks/01-key.json'),'utf8'));
  await ev(({s,variant})=>{
   s.savedAt=Date.now();s.stock=320;s.tea=100;s.completedOrders=variant===2?40:3;
   s.legacyProgress=variant===2?40:0;s.reputationBase=4;
   s.commissionIndex=variant===2?ferryStart:0;
   s.completedPotionOrders=variant===2?Object.keys(potionData).filter(x=>x!=='legacy'):['tea'];
   s.orders=[{id:'tea',quantity:1,customer:'Травница Мира'}];s.fairProject={route:null,delivered:variant===2?2:0};
   s.upgradeLevels={...s.upgradeLevels,slot:1,capacity:2};
   for(const id of [...Object.keys(potionData),...Object.keys(essenceRecipes)])if(id!=='tea')s.potionStock[id]=90;
   const key=legacySaveKey+':slot:1';localStorage.setItem(key,JSON.stringify(s));localStorage.setItem(key+':skip-guide','1');
  },{s:fixture,variant});await resume();
  // Same requirements before/after an actual reload; a single leaf must not silently disappear on intro completion.
  if(variant<2){
   const initial=await ev(()=>[tea,stock,coins]);
   assert(await ev(()=>fulfillOrder(0,orders[0])));
   assert.deepEqual(await ev(()=>[tea,stock,coins]),[initial[0]-1,initial[1],initial[2]+9]);
   await checkpoint('intro boundary');nOrders++;
  }
  // Random board submissions and invalid repeat attempts through multiple on-disk round trips.
  let seed=7193+variant;const roll=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>8)/16777216;
  for(let i=0;i<36;i++){
   const j=i%5===0?0:Math.floor(roll()*(await ev(()=>orders.length)));
   const result=await ev(j=>{
    const o=orders[j],before=[coins,tea,stock,completedOrders],reward=orderReward(o),ok=fulfillOrder(j,o);
    return {ok,stale:fulfillOrder(j,o),before,after:[coins,tea,stock,completedOrders],reward};
   },j);
   assert(result.ok,file+' seed step '+i);
   assert(!result.stale,'stale order accepted');
   assert.equal(result.after[0]-result.before[0],result.reward);
   assert.equal(result.after[3],result.before[3]+1);
   if(j===0)assert.deepEqual(result.after.slice(1,3),[result.before[1]-1,result.before[2]-5],file+' repeat tea bundle');
   nOrders++;if([0,5,14,24,35].includes(i))await checkpoint('board step '+i);
  }
  // Seed the post-fair boundary. All later transitions are normal game handlers / UI.
  await ev(()=>{
   fairProject.route='warm';fairProject.delivered=2;legacyProgress=40;commissionIndex=ferryStart;
   for(const id of ['sun','wind','rainbow'])completedPotionOrders.add(id);
   syncProgressOrder();page='orders';render();
  });
  const sequence=variant===1?['orchard','crossing']:['crossing','orchard'];
  for(const event of sequence){
   await ev(e=>chooseAfterFairRoute(e),event);await checkpoint('accept '+event);
   assert.equal(await ev(()=>orders[1].event),event);
   const coins0=await ev(()=>coins);assert(await ev(()=>fulfillOrder(1,orders[1])));nOrders++;
   assert.equal(await ev(()=>coins),coins0+(event==='crossing'?170:150));
   await checkpoint('deliver '+event);
   if(event==='crossing')assert.equal(await ev(()=>distillCapacity()),3);
   else assert.equal(await ev(()=>mirrorUnlocked()),true);
   assert.equal(await ev(()=>afterFair.master),false);
  }
  const [start,end]=await ev(()=>[ferryStart,commissions.length]);
  assert.equal(end-start,8);
  for(let i=start;i<end;i++){
   const before=await ev(()=>({
    index:commissionIndex,goal:orders[1].goal,id:orders[1].commission,night:nightAvailable(),
    items:orders[1].items,expected:commissions[commissionIndex],
    counts:orders[1].items.map(item=>potionCount(item.id)),money:coins,reward:orderReward(orders[1])
   }));
   assert.equal(before.index,i);
   assert.equal(before.night,false);
   assert.equal(before.goal,'commission');
   assert.equal(before.id,before.expected.id);
   assert.deepEqual(before.items,before.expected.items);
   const result=await ev(()=>{
    const order=orders[1];
    const accepted=fulfillOrder(1,order);
    const duplicate=fulfillOrder(1,order);
    return {accepted,duplicate,index:commissionIndex,money:coins,counts:order.items.map(item=>potionCount(item.id))};
   });
   assert.deepEqual(result,{
    accepted:true,duplicate:false,index:i+1,money:before.money+before.reward,
    counts:before.items.map((item,k)=>before.counts[k]-item.quantity)
   });
   nOrders++;
   await checkpoint('commission '+before.id);
  }
  assert(await ev(()=>nightAvailable()));
  await ev(()=>{page='orders';render();showVoyage()});
  await click(variant===1?'Зажечь маяки':'Провести лодку');await checkpoint('voyage selected');
  assert(await ev(()=>fulfillOrder(1,orders[1])));nOrders++;await checkpoint('voyage completed');
  const bottle=await ev(()=>potionCount('legacy'));
  for(const [stage,label] of ['Выпить','Создать ключ','Открыть'].entries()){
   await ev(()=>{page='orders';render();legacyDialog()});await click(label);
   assert.equal(await ev(()=>afterFair.legacyStage),stage+1);
   assert.equal(await ev(()=>potionCount('legacy')),bottle-1);await checkpoint('letter step '+(stage+1));
  }
  for(const pass of [0,1]){
   const essence=await ev(()=>potionCount('lunar_essence'));
   await ev(()=>showDockOrders());const offers=await ev(()=>afterFair.offers.slice());
   assert.equal(new Set(offers).size,2);await checkpoint('offered pair '+pass);
   await ev(()=>showDockOrders());assert.deepEqual(await ev(()=>afterFair.offers.slice()),offers);
   await click(/^Взять заказ:/);assert.equal(await ev(()=>potionCount('lunar_essence')),essence-pass);
   await checkpoint('accepted dock '+pass);assert.equal(await ev(()=>orders[1].goal),'dock');
   assert(await ev(()=>fulfillOrder(1,orders[1])));nOrders++;await checkpoint('delivered dock '+pass);
  }
  assert.deepEqual(errors,[]);await c.close();console.log('PASS',file,reloads,'save/reload checkpoints;',nOrders,'successful orders; all story stages persisted');
 }}finally{await b.close()}
})().catch(err=>{console.error(err);process.exit(1)});
