/* Метки и подсказки принадлежат конкретному слоту. Старые открытия остаются прочитанными. */
(() => {
  const css=document.createElement('style');
  css.textContent=`
    .plant-option.has-news,.queue-action.has-news{position:relative}
    .has-news::after,.quest-news::after{content:"";position:absolute;z-index:5;pointer-events:none;
      width:25px;height:25px;right:5px;top:3px;background:url('Спрайты/Общие/Интерфейс/discovery.svg') center/contain no-repeat}
    .home-card .has-news::after{width:37px;height:37px;right:18px;top:8px}
    .plant-option.has-news::after{right:22px;top:15px}
    .quest-news::after{width:34px;height:54px;right:10px;top:5px;background-image:url('Спрайты/Общие/Интерфейс/quest.svg')}
    .home-card .quest-news::after{top:-15px;right:14px;width:51px;height:80px}
    .dialog.framed-dialog.quest-invite p{line-height:1.3}
    .dialog.framed-dialog.quest-invite .queue-action{margin:8px 12px;width:220px}
    .viewport:has(.cover) .edge-notice{visibility:hidden}
    .quest-invite p:first-of-type:before{content:'';display:inline-block;width:35px;height:56px;vertical-align:middle;
      margin-right:12px;background:url('Спрайты/Общие/Интерфейс/quest.svg') center/contain no-repeat}
  `;
  document.head.append(css);
  let known=new Set(), unread=new Set(), taught=new Set(), initialized=false;
  const markers=new WeakMap();
  const catalog=()=>{
    const progress=orderProgress(), entries=[];
    for(const [kind,items] of [['garden',plants],['shop',shopItems]]){
      for(const item of items)if(progress>=item.orders)entries.push([kind,item.id,item.name]);
    }
    for(const [id,p] of Object.entries(potionData))if(potionRecipeOpen(id))entries.push(['potions',id,p.name]);
    if(progress>=12)entries.push(['tool','mortar','Ступка']);
    if(fairProject.delivered===2){
      entries.push(['tool','distillery','Перегонный куб']);
      for(const [id,p] of Object.entries(essenceRecipes))entries.push(['essences',id,p.name]);
    }
    if(fairAvailable()&&!fairProject.delivered&&!fairProject.route)entries.push(['quest','fair','Лунная ярмарка']);
    if(mirrorUnlocked()&&!beds.some(isMirrorBed))entries.push(['garden','mirror_flower','Зеркальный цветок']);
    if(nightAvailable())entries.push(['quest','voyage','Ночной рейс']);
    else if(fairProject.delivered===2&&!legacyAvailable()&&orders[1]?.goal!=='dock')entries.push(['quest','after','После ярмарки']);
    if(legacyAvailable()&&!afterFair.master)entries.push(['quest','box','Шкатулка']);
    return entries.map(([group,id,name])=>({group,id,name,key:group+'/'+id}));
  };
  function init(saved){
    const s=saved?.discoveries;
    known=new Set(Array.isArray(s?.known)?s.known:catalog().map(x=>x.key));
    unread=new Set(Array.isArray(s?.unread)?s.unread:[]);
    taught=new Set(Array.isArray(s?.taught)?s.taught:[]);
    // В ранних слотах приглашение могли показать задолго до первого доступного набора.
    if(!fairAvailable()){
      known.delete('quest/fair');unread.delete('quest/fair');taught.delete('fair');
    }
    if(beds.some(isMirrorBed)||Object.values(mirrorStock).some(n=>n>0))taught.add('mirror');
    initialized=true;
  }
  function snapshot(){
    return {known:[...known],unread:[...unread],taught:[...taught]};
  }
  function dismiss(button){
    const marker=markers.get(button);
    if(!marker)return;
    for(const key of marker.keys)unread.delete(key);
    // Метка раздела исчезает одновременно с последней непросмотренной карточкой.
    for(const control of view.querySelectorAll('.has-news')){
      const item=markers.get(control);
      if(!item||item.keys.some(key=>unread.has(key)))continue;
      control.classList.remove('has-news');
      if(item.description===null)control.removeAttribute('aria-description');
      else control.setAttribute('aria-description',item.description);
      markers.delete(control);
    }
    saveGame();
  }
  function endorse(button,keys,leaf=false,quest=false){
    if(!button||!keys.length)return;
    if(!quest){
      markers.set(button,{keys,description:button.getAttribute('aria-description')});
    }
    if(!quest&&leaf){
      // В книге зелье читается только при активации кнопки, включая Enter и пробел.
      const potionCard=page==='recipes'&&recipeTab==='potions';
      if(!potionCard)button.addEventListener('pointermove',event=>{
        if(event.pointerType!=='touch')dismiss(button);
      });
      button.addEventListener('click',()=>dismiss(button),{capture:true,once:true});
    }
    button.classList.add(quest?'quest-news':'has-news');
    button.setAttribute('aria-description',quest?'Новое поручение':'Есть новое');
    if(quest&&leaf)button.addEventListener('click',()=>keys.forEach(k=>unread.delete(k)),{capture:true,once:true});
  }
  function invite(){
    if(page!=='orders'||!fairAvailable()||view.querySelector('.cover')||!unread.has('quest/fair')||taught.has('fair'))return;
    taught.add('fair');
    closeNotice();
    const {pane,close}=framedAutomationDialog('Поручение от Саввы','quest-invite');
    const line=document.createElement('p');
    line.textContent='Савве нужны два набора зелий для Лунной ярмарки. Первый заказ уже доступен.';
    pane.append(line);
    framedConfirmAction(pane,'К ярмарке',()=>{unread.delete('quest/fair');close();showFairProject()});
    dialogAction(pane,'Позже',close).className='queue-action';
  }
  const tips={
    shop:'В магазине можно купить ингредиенты для зелий. Выберите товар и количество.',
    mortar:'В ступке можно измельчать ингредиенты в порошки для зелий.',
    distillery:'В перегонном кубе из двух зелий получается одна эссенция.',
    supplier:'Поставщик докупит недостающие товары из магазина при запуске партии.',
    queue:'Пока котёл занят, следующую партию можно поставить в очередь.'
  };
  function update(){
    if(!initialized||!activeSlot)return;
    if(currentNotice?.dataset.guide && currentNotice.dataset.guide!==page)closeNotice();
    if(page==='start')return;
    const entries=catalog(), fresh=entries.filter(item=>!known.has(item.key));
    for(const entry of fresh){known.add(entry.key);unread.add(entry.key)}
    for(const key of unread)if(!entries.some(item=>item.key===key))unread.delete(key);
    if(page==='lab')unread.delete('tool/'+labMode);
    const items=entries.filter(x=>unread.has(x.key));
    const buttons=[...view.querySelectorAll('button[aria-label]')];
    const byName=label=>buttons.find(b=>b.getAttribute('aria-label')===label);
    const group=(...groups)=>items.filter(i=>groups.includes(i.group)).map(i=>i.key);
    const mark=(label,...groups)=>endorse(byName(label),group(...groups));
    const progress=orderProgress();
    const recipes={
      cauldron:group('potions'),
      distillery:group('essences'),
      mortar:items.filter(i=>progress>=grindRecipes[i.id]?.orders).map(i=>i.key)
    };
    if(page==='home'){
      mark('Открыть ИНГРЕДИЕНТЫ','garden','shop');
      endorse(byName('Открыть ЛАБОРАТОРИЯ'),[...group('tool'),...Object.values(recipes).flat()]);
      mark('Рецепты','potions','essences');
      endorse(byName('Открыть ЗАКАЗЫ'),group('quest'),false,true);
    }else if(page==='ingredients'){
      mark('Открыть Сад','garden');mark('Открыть Магазин','shop');
    }else if(page==='garden'){
      for(const btn of buttons)if(btn.getAttribute('aria-label')==='Посадить')endorse(btn,group('garden'));
    }else if(page==='recipes'){
      mark('Зелья','potions');mark('Эссенции','essences');
    }else if(page==='lab'){
      for(const control of buttons.filter(b=>b.dataset.labTool)){
        const id=control.dataset.labTool;
        const keys=recipes[id].slice();
        if(unread.has('tool/'+id))keys.push('tool/'+id);
        endorse(control,keys);
      }
      endorse(view.querySelector('#lab-option-picker'),recipes[labMode]);
    }
    for(const {group:g,name,key} of items){
      if(page==='recipes'&&g===recipeTab)endorse(byName(name),[key],true);
      if(page==='shop'&&g==='shop')endorse(byName('Товар: '+name),[key],true);
      if(page==='orders'&&g==='quest')endorse(byName(name),[key],true,true);
    }
    if(unread.has('quest/fair'))queueMicrotask(invite);
    const mode=page==='lab'?labMode:page;
    const tip=mode==='shop'&&shopItems.some(x=>x.orders<=orderProgress())?'shop':
      mode==='mortar'||mode==='distillery'?mode:
      mode==='cauldron'&&upgradeLevels.queue?'queue':
      page==='upgrades'&&selectedUpgrade==='supplier'&&upgradeLevels.supplier?'supplier':null;
    if(tip&&!taught.has(tip)&&legacySaveKey!=='lunar-shop:unlocked:v1'){
      taught.add(tip);notice(tips[tip]);currentNotice.dataset.guide=page;
    }
    const pendingNames=[...pendingRecipeUnlocks];
    const extras=fresh.filter(x=>!['mirror_flower','distillery'].includes(x.id)&&['shop','tool','garden'].includes(x.group));
    if(extras.length&&page==='orders')queueMicrotask(()=>{
      if(view.querySelector('.cover')||page!=='orders')return;
      const groups={garden:'В саду',shop:'В магазине',tool:'В лаборатории'};
      const message=Object.entries(groups).flatMap(([group,title])=>{
        const names=extras.filter(x=>x.group===group).map(x=>x.name);
        return names.length?[title+' · '+names.join(', ')]:[];
      });
      const recipes=pendingNames.length?'Новые рецепты · '+pendingNames.join(', '):'';
      notice([recipes,...message].filter(Boolean).join('\n'));
    });
  }
  function mirrorTip(){
    if(!initialized||taught.has('mirror'))return '';
    taught.add('mirror');
    return 'Посадите цветок и дайте ему один флакон зелья. Копии созревают за '+mirrorCycleSeconds+' с и годятся только для куба. Автосбор — до '+mirrorHarvestTarget+' копий на вид.';
  }
  function markPicker(pane){
    if(pane.querySelector('[aria-label="Зеркальный цветок"]:enabled')){
      const tip=mirrorTip();
      if(tip){
        notice('Зеркальный цветок\n'+tip);
        currentNotice.dataset.guide=page;
        currentNotice.style.width='360px';
        saveGame();
      }
    }
    if(!initialized||!unread.size)return;
    const available=catalog().filter(x=>unread.has(x.key));
    for(const btn of pane.querySelectorAll('.plant-option:enabled')){
      const label=(btn.getAttribute('aria-label')||btn.textContent).split(' · ')[0].trim();
      const item=available.find(x=>x.name===label);
      if(item)endorse(btn,[item.key],true);
    }
  }
  view.addEventListener('click',()=>{
    if(currentNotice?.dataset.guide)closeNotice();
  },true);
  window.discoveries={init,update,snapshot,markPicker,mirrorTip};
})();

/* Обучение следует за состоянием производства. Не меняет запасы и таймеры. */
(() => {
  if (legacySaveKey !== 'lunar-shop:standard:v1') return;
  const css = document.createElement('style');
  css.textContent = `
    .lesson{position:absolute;left:154px;top:7px;width:452px;height:127px;z-index:45;
      display:flex;flex-direction:column;justify-content:center;align-items:center;
      padding:10px 19px;font:700 22px/1.16 Lora,Georgia,serif;text-align:center;color:#492f20}
    .lesson button{background:none;border:none;color:#604126;font:600 19px Lora,Georgia,serif;
      text-decoration:underline;cursor:pointer;padding:5px 16px}
    .lesson button:focus-visible{outline:3px solid #536520}
    .viewport .lesson-target{box-shadow:0 0 0 5px #ffef96,0 0 18px 7px #efa62f;
      border-radius:24px}
    .viewport .home-card .lesson-target{border-radius:54px}
    .viewport[data-page="home"] .lesson{left:254px;width:730px;height:151px;top:17px}
    .viewport[data-page="orders"] .lesson{left:292px;top:727px;width:640px}
  `;
  document.head.append(css);

  let skipped=false, lesson, line, target;
  const enter=enterSlot;
  enterSlot=async function(slot,saved){
    if(activeSlot||slotOpening)return;
    await enter(slot,saved);
    if(!activeSlot||activeSlot.key!==slot.key)return;
    try{
      if(!saved)localStorage.removeItem(slot.key+':skip-guide');
      skipped=!!saved && localStorage.getItem(slot.key+':skip-guide')==='1';
    }catch{skipped=false}
    if(!saved){
      const {pane,close}=framedAutomationDialog('Лунная лавка','intro-dialog');
      const intro=document.createElement('p');
      intro.textContent='Вы унаследовали маленькую алхимическую лавку. Выращивайте травы и варите зелья. Покупатели уже ждут вас!';
      pane.append(intro);
      framedConfirmAction(pane,'Начать',close).focus();
    }
    if(!skipped && completedOrders===0){
      let previousOrders=completedOrders;
      const observer=new MutationObserver(update);
      observer.observe(view,{childList:true});
      const tick=setInterval(update,500);
      function update(){
        if(!activeSlot || skipped || completedOrders>=1){
          observer.disconnect();
          clearInterval(tick);
          clear();
          if(activeSlot&&!skipped&&previousOrders===0&&completedOrders===1){
            const next=tea>0?'Мятный чай для второго покупателя уже готов.':brewReady?'Мятный чай для второго покупателя готов к сбору.':boiling?'Мятный чай для второго покупателя уже варится.':'Теперь приготовьте мятный чай для второго покупателя самостоятельно.';
            notice('Вы сварили своё первое зелье! '+next);
          }
          return;
        }
        previousOrders=completedOrders;
        draw();
      }
      update();
    }
  };

  function clear(){
    target?.classList.remove('lesson-target');
    if(lesson){
      panelFrames.delete(lesson);
      frameResize.unobserve(lesson);
      lesson.remove();
      lesson=null;
    }
  }

  function next(){
    const remaining=end=>Math.max(1,Math.ceil((end-Date.now())/1000))+' сек.';
    const crop=beds.find(b=>b.state==='ready');
    const growing=beds.filter(b=>b.state==='growing').sort((a,b)=>a.end-b.end)[0];
    if(tea>0)return ['orders','Выполнить','Сдайте чай покупателю.'];
    if(brewReady)return ['lab','Собрать зелье','Заберите готовый мятный чай.'];
    if(boiling)return [null,null,'Чай варится ещё '+remaining(brewEnd)];
    if(stock>=2)return ['lab','Варить','Сварите чай из двух мятнолистов.'];
    if(crop)return ['garden','Собрать Мятнолист','Соберите мятнолист для чая.'];
    if(growing)return [null,null,'До сбора '+remaining(growing.end)];
    return ['garden','Посадить','Посадите мятнолист для чая.'];
  }

  function draw(){
    const dialog=view.querySelector('.cover');
    if(dialog){
      clear();
      const mint=dialog.querySelector('.garden-plant-menu .plant-option:enabled');
      if(mint){mint.classList.add('lesson-target');target=mint}
      return;
    }
    const [dest,label,action]=next();
    let message=action, control=label;
    if(dest && page!==dest){
      if(page==='home'){
        const card={garden:'Ингредиенты',lab:'Лаборатория',orders:'Заказы'}[dest];
        message='Откройте «'+card+'». '+action;
        control='Открыть '+card.toUpperCase();
      }else if(page==='ingredients' && dest==='garden'){
        message='Откройте сад. '+action;
        control='Открыть Сад';
      }else if(page==='orders' && dest==='lab'){
        control='К рецепту';
        message=brewReady?'Перейдите к рецепту и заберите чай.':'Перейдите к рецепту чая.';
      }else if(page==='lab' && dest==='orders'){
        control='К заказам';
        message='Откройте заказы и сдайте чай.';
      }else if(page==='lab' && dest==='garden' && stock<2){
        control='Вырастить в саду: Мятнолист';
        message='Перейдите в сад. '+action;
      }else{
        control='Назад';
        message='Вернитесь назад. '+action;
      }
    }
    if(page==='home' && completedOrders===0 && stock===0 && tea===0 && !boiling && !brewReady && beds.every(b=>!b.plant || b.state==='empty')){
      message='Откройте «Ингредиенты», чтобы вырастить мятнолист для чая.';
    }
    const el=control && view.querySelector('button[aria-label="'+control+'"]:enabled');
    if(target!==el){
      target?.classList.remove('lesson-target');
      target=el;
      target?.classList.add('lesson-target');
    }
    if(!['home','lab','garden','orders','ingredients'].includes(page)){clear();return}
    if(!lesson?.isConnected){
      lesson=document.createElement('aside');
      lesson.className='lesson';
      line=document.createElement('span');
      const skip=document.createElement('button');
      skip.textContent='Пропустить обучение';
      skip.onclick=()=>{
        skipped=true;
        try{localStorage.setItem(activeSlot.key+':skip-guide','1')}catch{}
        clear();
      };
      lesson.append(line,skip);
      view.append(lesson);
      addPanelFrame(lesson,common+'Интерфейс/notification_panel.png',[245,230],[43,40],[85,114,2004,494]);
    }
    if(line.textContent!==message)line.textContent=message;
  }
})();
