/* Звук лавки. Web Audio, без сетевых запросов и зависимости от слота. */
(()=>{
 const key='lunar-shop:sound:v1', defaults={master:70,fx:65,music:35}, prefs={...defaults};
 function readPrefs(){
  const result={...prefs};
  try{
   const saved=JSON.parse(localStorage.getItem(key)||'{}');
   for(const k of Object.keys(defaults)){
    // Each slider owns a separate atomic storage key; the aggregate migrates older saves.
    const raw=localStorage.getItem(key+':'+k);
    const n=raw===null?saved?.[k]:Number(raw);
    result[k]=Number.isInteger(n)&&n>=0&&n<=100?n:defaults[k];
   }
  }catch{}
  return result;
 }
 Object.assign(prefs,readPrefs());
 // Файлы воспроизводятся и при запуске напрямую через file://.
 const voices=new Map();
 let enabled=false, lastClick=-1000, bubble=0;
 function levels(){
  window.shopMusic?.levels(prefs);
  for(const [clip,volume] of voices){
   clip.volume=prefs.master*prefs.fx*volume/10000;
   if(document.hidden||!clip.volume){clip.pause();voices.delete(clip)}
  }
 }
 levels();
 function sync(){
  Object.assign(prefs,readPrefs());levels();
  for(const slider of view.querySelectorAll('input[data-sound-pref]')){
   const n=prefs[slider.dataset.soundPref];
   slider.value=n;slider.nextElementSibling.textContent=n;
  }
 }
 window.addEventListener('storage',e=>{if(e.key===null||e.key===key||e.key.startsWith(key+':'))sync()});
 document.addEventListener('visibilitychange',sync);
 function enable(){
  if(enabled)return;
  enabled=true;
  window.shopMusic?.start();
 }
 for(const type of ['pointerdown','keydown','click'])document.addEventListener(type,enable,true);
 function play(file,volume=.55){
  if(!enabled||document.hidden||!prefs.fx||!prefs.master)return;
  const now=performance.now();
  if(file==='Интерфейс и торговля/click_001.ogg'&&now-lastClick<85)return;
  lastClick=now;
  if(voices.size>=4){const first=voices.keys().next().value;first.pause();voices.delete(first)}
  const clip=new Audio('Звуки/'+file);
  clip.volume=prefs.master*prefs.fx*volume/10000;
  voices.set(clip,volume);
  const release=()=>voices.delete(clip);
  clip.onended=clip.onerror=release;
  clip.play().catch(release);
 }
 const rustles=['Сад/harvest.flac','Сад/harvest2.flac','Сад/harvest3.flac','Сад/harvest4.flac'];
 let lastRustle, remaining=[];
 function playHarvest(){
  if(document.hidden||!prefs.fx||!prefs.master)return;
  if(!remaining.length)remaining=rustles.slice();
  const choices=remaining.filter(file=>file!==lastRustle);
  lastRustle=choices[Math.floor(Math.random()*choices.length)];
  remaining.splice(remaining.indexOf(lastRustle),1);
  play(lastRustle,.42);
 }
 const ready=()=>finishedBrews.length+finishedGrinds.length+finishedDistills.length;
 // Событие приходит при выдаче всей партии, в том числе при автосборе.
 let lastPour=-Infinity;
 window.shopSound={
  brewCollected(){
   const now=performance.now();
   if(document.hidden||page==='start'||now-lastPour<900)return;
   lastPour=now;
   play('Лаборатория/pour-soft.wav',.85);
  },
  grindCollected(){
   if(page!=='start')play('Лаборатория/grains.wav',.5);
  }
 };
 let count=ready(), slot=activeSlot, lastSignal=-1000;
 setInterval(()=>{
  const n=ready(),signal=n>count&&slot===activeSlot;
  count=n;slot=activeSlot;
  if(signal&&activeSlot&&page!=='start'&&performance.now()-lastSignal>500){
   play('Лаборатория/glass_003.ogg',.38);lastSignal=performance.now();
  }
 },125);
 document.addEventListener('change',e=>{
  if(e.target.matches('input[type=checkbox]'))play('Интерфейс и торговля/switch_002.ogg',.42);
 });
 const bedCount=state=>beds.filter(b=>b.state===state).length;
 document.addEventListener('click',event=>{
  const control=event.target.closest('button,[role=button]');
  if(!control)return;
  const old={page,startScreen,coins,completedOrders,progress:orderProgress(),fair:fairProject.delivered,levels:JSON.stringify(upgradeLevels),
   planting:bedCount('growing'),crops:bedCount('ready'),master:afterFair.master,labMode,
   boiling,activeGrind,distillBatch,ready:ready(),brews:finishedBrews.length,grinds:finishedGrinds.length};
  setTimeout(()=>{
   if(old.page==='start'||page==='start'){
    count=ready();slot=activeSlot;
    return play(page==='start'||old.startScreen==='settings'?'Интерфейс и торговля/click_001.ogg':'Интерфейс и торговля/doorOpen_1.ogg',.32);
   }
   if(!old.master&&afterFair.master)return play('Открытия и сюжет/Cure5.wav',.5);
   if(fairProject.delivered===2&&old.fair!==2)return play('Открытия и сюжет/Cure3.wav',.5);
   if(completedOrders>old.completedOrders){
    if(Object.values(potionData).some(p=>p.orders>old.progress&&p.orders<=orderProgress()))return play('Открытия и сюжет/confirmation_001.ogg');
    return play('Интерфейс и торговля/handleCoins.ogg');
   }
   if(old.levels!==JSON.stringify(upgradeLevels))return play('Открытия и сюжет/Cure1.wav',.46);
   if(old.crops>bedCount('ready'))return playHarvest();
   if(old.planting<bedCount('growing'))return play('Сад/plant.ogg',.40);
   if(old.brews>finishedBrews.length)return; // Переливание уже запущено в collectBrews.
   if(!old.boiling&&boiling)return play(++bubble%2?'Лаборатория/bubbles-single1.wav':'Лаборатория/bubbles-single2.wav',.55);
   if(!old.activeGrind&&activeGrind)return; // Звучит само растирание, без отдельного удара.
   if(!old.distillBatch&&distillBatch)return play('Лаборатория/bottle-shake-09.flac');
   if(old.grinds>finishedGrinds.length)return; // Пересыпание запускает collectGroundIngredients.
   if(old.ready>ready())return play('Лаборатория/bottle-close-03.flac');
   if(coins<old.coins)return play('Интерфейс и торговля/handleCoins2.ogg');
   if(page==='recipes'&&old.page!==page)return play('Интерфейс и торговля/bookOpen.ogg',.44);
   if(page==='lab'&&old.labMode!==labMode)return play('Лаборатория/bottle-open-02.flac',.35);
   play('Интерфейс и торговля/click_001.ogg',.32);
  },0);
 },true);
 const css=document.createElement('style');
 css.textContent=`
 .start-menu .sound-row{display:flex;align-items:center;justify-content:space-between;font-size:30px;width:740px;min-height:84px}
 .sound-row input[type=range]{appearance:none;margin-left:auto;margin-right:24px;width:320px;height:40px;background:transparent;cursor:pointer}
 .sound-row input[type=range]::-webkit-slider-runnable-track{background:url("Спрайты/Лаборатория/Очереди/toggle_off.png") 74% center/650% 100% no-repeat;height:22px;border-radius:20px}
 .sound-row input[type=range]::-webkit-slider-thumb{appearance:none;width:40px;height:40px;margin-top:-9px;background:url("Спрайты/Лаборатория/Очереди/toggle_on.png") right center/auto 100% no-repeat;border-radius:50%}
 .sound-row input:focus-visible{outline:2px solid #ffdb8c;outline-offset:3px}
 `;
 document.head.append(css);
 function settings(){
  if(page!=='start'||startScreen!=='settings')return;
  const message=view.querySelector('.start-menu-options p');
  if(!message)return;
  const box=document.createElement('section');message.replaceWith(box);
  const title=document.createElement('h2');title.textContent='Звук';box.append(title);
  function save(k,n){
   Object.assign(prefs,readPrefs());prefs[k]=n;
   try{
    localStorage.setItem(key+':'+k,String(n));
    Object.assign(prefs,readPrefs());localStorage.setItem(key,JSON.stringify(prefs));
   }catch{}
   levels();
  }
  for(const [k,name] of [['master','Общая громкость'],['fx','Эффекты'],['music','Музыка']]){
   const label=document.createElement('label'),slider=document.createElement('input'),value=document.createElement('span');
   label.className='sound-row';slider.type='range';slider.dataset.soundPref=k;slider.value=prefs[k];slider.setAttribute('aria-label',name);
   value.textContent=prefs[k];value.style.width='65px';label.append(name,slider,value);box.append(label);
   slider.oninput=()=>{value.textContent=slider.value;save(k,slider.valueAsNumber)};
   slider.onchange=()=>{if(k!=='music')play('Интерфейс и торговля/click_001.ogg',.32)};
  }
 }
 new MutationObserver(settings).observe(view,{childList:true});
 settings();
})();
