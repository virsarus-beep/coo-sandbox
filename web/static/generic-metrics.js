/* Non-quote metrics retain null for unknown values. */
(function(root){
  'use strict';
  const definitions={
    rent_rate:{name:'Средняя ставка аренды',unit:'₽ за 30 дней',target:'above',value:'Ставка, ₽ за 30 дней',help:'Аренда бытовки вместе с комплектацией. Доставку и возвратный залог не включаем.'},
    outside_quotes:{name:'КП из других каналов',unit:'КП',target:'range',integer:true,value:'Количество сделок с КП',help:'Каждую сделку учитываем один раз. Включаем действующие и новые маркетинговые каналы, кроме Авито.'},
    quote_payment:{name:'Переход КП к оплате',unit:'%',target:'minimum',ratio:true,numerator:'Сделок с первой оплатой',denominator:'Сделок с КП',help:'Считаем оплаты по тем же сделкам, которым передали КП за выбранный период, включая оплаты позже. Ориентир не влияет на премию за КП.'},
    large_clients:{name:'Крупные клиенты',unit:'клиентов',target:'minimum',integer:true,value:'Количество новых клиентов',help:'Новый клиент из маркетинга. Сумма оплат аренды опалубки по первой сделке больше 2 млн ₽. Покупку, залог и другие доплаты исключаем.'},
    marketing_budget:{name:'Расходы маркетинга',unit:'₽',target:'maximum',value:'Расходы, ₽',help:'Общий бюджет и расходы на оба направления. Не делим бюджет между направлениями без подтверждения.'},
    total_quotes:{name:'Сделки с КП всего',unit:'КП',target:'minimum',integer:true,value:'Количество сделок с КП',help:'Подтверждённые предложения по бытовкам и аренде опалубки вместе, без повторного учёта одного запроса.'},
    fleet_occupancy:{name:'Загрузка парка бытовок',unit:'%',target:'range',ratio:true,numerator:'Бытовок в аренде',denominator:'Всего бытовок в парке',help:'Показатель компании. Считаем по состоянию на одну дату, это общий результат маркетинга, продаж и филиалов.'}
  };
  const number=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
  const format=v=>v==null?'Не указан':number.format(v);
  const def=r=>definitions[r?.metric_type]||null;
  const isGeneric=r=>!!def(r);
  function target(r){
    const d=def(r);if(!d||r.target_value==null)return 'Не указан';
    const one=format(r.target_value),unit=' '+d.unit;
    if(d.target==='range'&&r.target_upper!=null)return 'от '+one+' до '+format(r.target_upper)+unit;
    return ({above:'выше ',maximum:'до ',minimum:'от ',range:'от '}[d.target]||'')+one+unit;
  }
  function actual(r){
    const d=def(r);if(!d)return null;
    if(d.ratio){
      if(r.numerator==null||r.denominator==null||r.denominator<=0)return null;
      return Math.round(10000*r.numerator/r.denominator)/100;
    }
    return r.actual_value==null?null:r.actual_value;
  }
  function factsValid(r){
    const d=def(r);if(!d)return false;
    if(d.ratio)return Number.isSafeInteger(r.numerator)&&r.numerator>=0&&Number.isSafeInteger(r.denominator)&&r.denominator>0&&r.numerator<=r.denominator;
    return Number.isFinite(r.actual_value)&&r.actual_value>=0&&(!d.integer||Number.isSafeInteger(r.actual_value));
  }
  function targetValid(r){
    const d=def(r);if(!d)return false;
    if(r.target_value==null)return r.target_upper==null;
    if(!Number.isFinite(r.target_value)||r.target_value<0)return false;
    if((d.ratio&&r.target_value>100)||(d.integer&&!Number.isSafeInteger(r.target_value)))return false;
    if(r.target_upper!=null&&(!Number.isFinite(r.target_upper)||r.target_upper<r.target_value||
      (d.ratio&&r.target_upper>100)||(d.integer&&!Number.isSafeInteger(r.target_upper))))return false;
    return true;
  }
  const escape=v=>String(v??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
  const date=d=>d?String(d).slice(0,10).split('-').reverse().join('.'):'Не указана';
  const display=(v,unit)=>v==null?'Не указан':format(v)+' '+unit;
  const field=(name,label,value='',attrs='')=>`<div class="field"><label for="gm-${name}">${label}</label><input id="gm-${name}" name="${name}" value="${escape(value)}" ${attrs}></div>`;
  const input=(name,label,value,integer=false,readonly=false)=>field(name,label,value,`type="number" step="${integer?'1':'0.01'}" min="0" max="1000000000000" inputmode="${integer?'numeric':'decimal'}" placeholder="Не указан" ${readonly?'readonly':''}`);
  const button=(action,label,primary=false)=>`<button type="button" class="btn${primary?' primary':''}" data-gm="${action}">${label}</button>`;
  const clean=r=>Object.fromEntries(Object.entries(r||{}).filter(([k])=>!['status','id','kind','proposal','version','statistics'].includes(k)));
  const byId=(ctx,id)=>(ctx.workspace?.planning||[]).find(x=>x.id===id);
  const describeFact=r=>{
    const d=def(r),v=actual(r);
    if(!d)return 'Не указан';
    const suffix=d.ratio&&v!=null?` (${format(r.numerator)} из ${format(r.denominator)})`:'';
    return display(v,d.unit)+suffix;
  };
  function defaultPeriod(today,type,parent){
    let ref=today;
    if(parent&&!(parent.period_start<=today&&today<=parent.period_end))ref=parent.period_start;
    const d=new Date(ref+'T00:00:00Z');
    if(!Number.isFinite(+d))return [ref,ref];
    const y=d.getUTCFullYear(),m=d.getUTCMonth();
    const size=type==='rent_rate'?3:['large_clients','fleet_occupancy'].includes(type)?12:1;
    const month=Math.floor(m/size)*size;
    const show=x=>new Date(x).toISOString().slice(0,10);
    let start=show(Date.UTC(y,month,1)),end=show(Date.UTC(y,month+size,0));
    if(parent){start=start<parent.period_start?parent.period_start:start;end=end>parent.period_end?parent.period_end:end;}
    return [start,end];
  }
  const direction=type=>({rent_rate:'cabins',outside_quotes:'marketing',quote_payment:'marketing',large_clients:'formwork',marketing_budget:'marketing',total_quotes:'marketing',fleet_occupancy:'cabins'})[type];
  function notice(host,text){const alert=host.querySelector('[role="alert"]');if(alert){alert.textContent=text;alert.scrollIntoView?.({block:'nearest'});}}
  async function save(ctx,host,action,payload){
    if(host.dataset.busy==='yes')return;
    host.dataset.busy='yes';
    const controls=Array.from(host.querySelectorAll('button:not(:disabled)'));
    controls.forEach(x=>x.disabled=true);
    try{
      const result=await ctx.mutate('entry.'+action,payload);
      if(host.isConnected)ctx.close();
      ctx.toast(({save:'Изменения сохранены',approve:'Утверждено',close:'Период закрыт'})[action]);
      const id=result?.id||payload.id;
      if(action!=='close'&&id&&byId(ctx,id))open(ctx,id);
    }catch(error){
      host.dataset.busy='';controls.forEach(x=>x.disabled=false);
      if(host.isConnected)notice(host,error.message||'Запись не сохранена');else ctx.toast(error.message||'Запись не сохранена');
    }
  }
  function confirmAction(ctx,r,action){
    const close=action==='close',label=close?'Закрыть период':'Утвердить';
    const note=close?(r.metric_type==='quote_payment'?'После закрытия ориентир останется фиксированным. Поздние оплаты можно будет добавить, количество КП останется прежним.':'После закрытия запись нельзя изменить.'):'После утверждения можно внести факт. Показатель останется без цели, если она не задана.';
    const box=ctx.modal(label+'?',`<section class="rm-dialog"><h3>${escape(r.title)}</h3><p>${note}</p><p role="alert"></p><div class="rm-actions">${button('back','Назад')}${button('confirm',label,true)}</div></section>`);
    const host=box.querySelector('.rm-dialog');
    host.onclick=e=>{const actionName=e.target.closest('button')?.dataset.gm;if(actionName==='back')return open(ctx,r.id);if(actionName==='confirm')return save(ctx,host,action,{id:r.id,version:r.version});};
  }
  function open(ctx,id){
    const r=byId(ctx,id),d=def(r);if(!d)return ctx.toast('Показатель недоступен');
    const closed=r.status==='closed',approved=r.status==='approved';
    const latePayments=closed&&r.metric_type==='quote_payment';
    const source=String(r.source_note||'').trim();
    const parent=byId(ctx,r.parent_id);
    const eligible=approved&&r.period_end<ctx.today&&r.fact_verified===true&&factsValid(r);
    const status=({draft:'Черновик',approved:'Утверждено',closed:'Закрыто'})[r.status]||'Черновик';
    const box=ctx.modal('Показатель',`<section class="rm-dialog gm-detail"><div class="rm-heading"><span class="rm-status">${status}</span><span>${escape(d.name)}</span></div>
      <h3>${escape(r.title)}</h3><div class="rm-meta">с ${date(r.period_start)} по ${date(r.period_end)}${r.assignee_display?' · '+escape(r.assignee_display):''}</div>
      ${parent?`<button type="button" class="rm-parent" data-gm="parent">↑ ${escape(parent.title)}</button>`:''}
      <div class="rm-metrics"><span class="rm-stat"><small>Ориентир</small><b>${escape(target(r))}</b></span><span class="rm-stat"><small>Факт</small><b>${escape(describeFact(r))}</b></span><span class="rm-stat"><small>Проверка факта</small><b>${r.fact_verified?'Подтверждён':'Не подтверждён'}</b></span></div>
      <p class="rm-note">Факт вводится вручную${r.fact_recorded_on?', обновлён '+date(r.fact_recorded_on):''}. ${escape(d.help)}</p>${source?`<div class="rm-info"><b>Источник и пояснение</b><p>${escape(source)}</p></div>`:''}
      ${!closed||latePayments?`<div class="rm-actions">${button('edit',latePayments?'Обновить оплаты':approved?'Внести факт':'Изменить')}${!closed&&!approved?button('approve','Утвердить',true):''}${eligible?button('close','Закрыть период',true):''}</div>`:''}
      <p role="alert"></p></section>`);
    const host=box.querySelector('.gm-detail');
    host.onclick=e=>{const action=e.target.closest('button')?.dataset.gm;if(action==='parent')return ctx.openEntry(parent.id);if(action==='edit')return edit(ctx,r);if(action==='approve'||action==='close')return confirmAction(ctx,r,action);};
  }
  function edit(ctx,current=null,type=null,parentId=null,onLegacy=null){
    const r=current||{},metricType=current?.metric_type||type,d=definitions[metricType];if(!d)return ctx.toast('Выберите показатель');
    const facts=current?.status==='approved'||(current?.status==='closed'&&metricType==='quote_payment'),parent=byId(ctx,r.parent_id||parentId),[start,end]=current?[r.period_start,r.period_end]:defaultPeriod(ctx.today,metricType,parent);
    const people=[...new Set(['Я',...(ctx.workspace?.people||[]).map(x=>x.name),r.assignee_display].filter(Boolean))];
    const who=r.assignee_display||((metricType==='fleet_occupancy')?'Я':people.includes('Мария')?'Мария':'Я');
    const targetLabel=d.target==='range'?'Ориентир от, '+d.unit:d.target==='above'?'Ориентир выше, '+d.unit:d.target==='maximum'?'Ориентир до, '+d.unit:'Ориентир от, '+d.unit;
    const source=String(r.source_note||'').trim();
    const parentOptions=(ctx.workspace?.planning||[]).filter(x=>['plan','goal'].includes(x.kind)&&x.id!==r.id&&x.status!=='closed');
    const select=(name,label,opts,value)=>`<div class="field"><label for="gm-${name}">${label}</label><select name="${name}" id="gm-${name}">${opts.map(([v,t])=>`<option value="${escape(v)}"${String(v)===String(value??'')?' selected':''}>${escape(t)}</option>`).join('')}</select></div>`;
    const draft=`${field('title','Название',r.title||d.name,'maxlength="200" required')}
      ${select('parent_id','Связь с планом или обязательством',[['','Без привязки'],...parentOptions.map(x=>[x.id,x.title])],r.parent_id||parentId||'')}
      ${select('assignee_display','Ответственный',[['','Не назначен'],...people.map(p=>[p,p])],who)}
      <div class="rm-two">${field('period_start','С',start,'type="date" required')}${field('period_end','По',end,'type="date" required')}</div>
      <div class="rm-two">${input('target_value',targetLabel,r.target_value??'',!!d.integer)}${d.target==='range'?input('target_upper','Ориентир до, '+d.unit,r.target_upper??'',!!d.integer):''}</div>
      <div class="field"><label for="gm-source_note">Источник и пояснение</label><textarea id="gm-source_note" name="source_note" rows="2" maxlength="4000">${escape(source)}</textarea></div>
      <p class="rm-note">Ориентир можно оставить незаполненным, если он ещё не согласован.</p>`;
    const factFields=`<h3>${escape(r.title)}</h3><p class="rm-note">Факт вводится вручную. ${escape(d.help)}${current?.status==='closed'?' Количество КП за закрытый период изменить нельзя.':''}</p>
      ${d.ratio?`<div class="rm-two">${input('numerator',d.numerator,r.numerator??'',true)}${input('denominator',d.denominator,r.denominator??'',true,current?.status==='closed')}</div>`:input('actual_value',d.value,r.actual_value??'',!!d.integer)}
      <label class="rm-check"><input type="checkbox" name="fact_verified" ${r.fact_verified?'checked':''}>Фактические данные подтверждены</label>`;
    const box=ctx.modal(facts?'Фактические данные':current?'Изменить черновик':'Новый показатель',`<form class="rm-dialog rm-editor gm-editor" autocomplete="off">${facts?factFields:draft}<p role="alert"></p><div class="rm-actions">${button('cancel','Отмена')}<button type="submit" class="btn primary">Сохранить</button></div></form>`);
    const form=box.querySelector('.gm-editor'),el=name=>form.elements.namedItem(name),str=name=>String(el(name)?.value??'').trim(),num=name=>str(name)===''?null:Number(str(name));
    form.onchange=event=>{if(facts&&event.target.name!=='fact_verified')el('fact_verified').checked=false;};
    form.onclick=event=>{if(event.target.closest('button')?.dataset.gm==='cancel')return current?open(ctx,current.id):ctx.close();};
    form.onsubmit=event=>{
      event.preventDefault();event.stopPropagation();
      const doc=clean(r);
      if(facts){
        if(d.ratio){doc.numerator=num('numerator');doc.denominator=num('denominator');}else doc.actual_value=num('actual_value');
        doc.fact_verified=!!el('fact_verified').checked;
        const values=d.ratio?[doc.numerator,doc.denominator]:[doc.actual_value];
        if(values.some(v=>v!=null&&(!Number.isFinite(v)||v<0))||(d.ratio&&doc.numerator!=null&&doc.denominator!=null&&doc.numerator>doc.denominator))return notice(form,'Проверьте значения факта.');
        if(doc.fact_verified&&!factsValid(doc))return notice(form,'Для подтверждения заполните корректные фактические данные.');
      }else{
        doc.metric_type=metricType;doc.title=str('title');doc.period_start=str('period_start');doc.period_end=str('period_end');doc.direction=direction(metricType);
        doc.parent_id=str('parent_id')||null;doc.assignee_display=str('assignee_display')||null;doc.target_value=num('target_value');doc.target_upper=d.target==='range'?num('target_upper'):null;doc.source_note=str('source_note')||null;
        if(!doc.title||!doc.period_start||!doc.period_end||doc.period_start>doc.period_end)return notice(form,'Введите название и корректный период.');
        if(!targetValid(doc))return notice(form,'Проверьте границы ориентира.');
        const owner=byId(ctx,doc.parent_id);if(owner&&(doc.period_start<owner.period_start||doc.period_end>owner.period_end))return notice(form,'Период должен находиться в пределах выбранного плана.');
      }
      return save(ctx,form,'save',{...(current?{id:current.id,version:current.version}:{}),kind:'kpi',document:doc});
    };
  }
  function create(ctx,parentId,legacy){
    return ctx.choose({title:'Выберите показатель',selected:'quote_cost',items:[{id:'quote_cost',label:'Стоимость сделки с КП'},...Object.entries(definitions).map(([id,d])=>({id,label:d.name}))],onSelect:type=>{
      if(type==='quote_cost')return legacy();
      return edit(ctx,null,type,parentId,legacy);
    }});
  }
  const api={definitions,def,isGeneric,target,actual,factsValid,targetValid,format,describeFact,defaultPeriod,open,edit,create};
  root.GenericMetrics=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
