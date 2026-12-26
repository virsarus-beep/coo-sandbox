/* Period plans, commitments and KPIs. Documents always come from the owner workspace. */
(function(root){
  'use strict';
  const kinds={goal:'Обязательство',plan:'План',kpi:'Показатель'};
  const directions={marketing:'Маркетинг',support:'Сопровождение',cabins:'Бытовки',formwork:'Аренда опалубки',
    operations:'Управление компанией',automation:'Автоматизация',sales:'Продажи',logistics:'Логистика'};
  const horizons={year:'Год',half:'Полугодие',quarter:'Квартал',month:'Месяц',week:'Неделя',custom:'Другой период'};
  const help={
    goal:'Какой результат компания получит к указанной дате? Укажите способ проверки и полномочия, затем добавьте планы на периоды.',
    plan:'Выберите обязательство или план на более длинный период. Опишите ожидаемый результат и разбейте работу на задачи с исполнителями и сроками.',
    kpi:'Учитывайте каждую сделку один раз после передачи клиенту коммерческого предложения. Стоимость сделки равна расходам на маркетинг, делённым на количество таких сделок.'
  };
  const labels={draft:'Черновик',approved:'Утверждено',closed:'Закрыто',proposal:'На согласовании'};
  const scopes={live:'Открытые',draft:'Черновики',approved:'Утверждённые',proposal:'На согласовании',closed:'Закрытые',all:'Все статусы'};
  const helpTitles={goal:'Как зафиксировать обязательство',plan:'Как составить план',kpi:'Как считаем результат'};
  const paths={search:'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2.5 5.5L22 22',filter:'M3 6h4m4 0h10M3 18h10m4 0h4M7 3v6m10 6v6',help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9.2 9a3 3 0 1 1 4.5 2.6c-1 .6-1.7 1-1.7 2.2m0 3h.01',plus:'M12 5v14M5 12h14'};
  const icon=key=>`<svg class="pi" aria-hidden="true" viewBox="0 0 24 24"><path stroke-width="1.8" d="${paths[key]}"/></svg>`;
  const state={};
  const e=v=>String(v??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
  const val=(dict,key)=>Object.hasOwn(dict,key)?dict[key]:key;
  const dir=key=>val(directions,key)||'Общее';
  const currency=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
  const fmt=v=>v==null?'—':currency.format(v);
  const rub=v=>v==null?'—':fmt(v)+' ₽';
  const date=d=>d?String(d).slice(0,10).split('-').reverse().join('.'):'—';
  const period=r=>date(r.period_start)+' – '+date(r.period_end);
  const entries=ctx=>ctx.workspace.planning||[];
  const byId=(ctx,id)=>entries(ctx).find(r=>r.id===id);
  const attached=(ctx,id)=>entries(ctx).filter(r=>r.parent_id===id);
  const categories=[['year',12],['half',6],['quarter',3],['month',1]];
  const dayMs=86400000;
  const ds=stamp=>new Date(stamp).toISOString().slice(0,10);
  function range(start,type) {
    const d=new Date(start+'T00:00:00Z');
    if(!Number.isFinite(+d)) return null;
    if(type==='week'){
      const mon=+d-(d.getUTCDay()+6)%7*dayMs;
      return [ds(mon),ds(mon+6*dayMs)];
    }
    const size=categories.find(([k])=>k===type)?.[1];
    if(!size) return null;
    const yr=d.getUTCFullYear(), mo=Math.floor(d.getUTCMonth()/size)*size;
    return [ds(Date.UTC(yr,mo,1)),ds(Date.UTC(yr,mo+size,0))];
  }
  function horizon(row) {
    for(const k of Object.keys(horizons)){
      const r=range(row.period_start,k);
      if(r&&r[0]===row.period_start&&r[1]===row.period_end) return k;
    }
    return 'custom';
  }
  function defaultRange(ctx,kind,parent) {
    const anchor=parent&&!(parent.period_start<=ctx.today&&ctx.today<=parent.period_end)?parent.period_start:ctx.today;
    const type=kind==='goal'?'year':kind==='kpi'?'month':
      ({year:'quarter',half:'quarter',quarter:'month',month:'week'}[parent&&horizon(parent)]||'month');
    const r=range(anchor,type);
    if(!parent||kind==='kpi') return r;
    if(type==='week'&&r[0]<parent.period_start) {
      const first=range(ds(Date.parse(r[0])+7*dayMs),'week');
      if(first[1]<=parent.period_end) return first;
    }
    return [r[0]<parent.period_start?parent.period_start:r[0],r[1]>parent.period_end?parent.period_end:r[1]];
  }
  function calc(r) {
    const n=r.actual_quotes,p=r.planned_quotes;
    const cents=x=>Math.round(x*100);
    const cost=r.actual_cost==null?null:cents(r.actual_cost);
    const saving=n!=null&&cost!=null&&r.cost_limit!=null?Math.max(0,cents(r.cost_limit)*n-cost):null;
    const result={price:n>0&&cost!=null?Math.round(cost/n)/100:null,percent:n!=null&&p>0?Math.round(10000*n/p)/100:null,
      savings:saving==null?null:saving/100,bonus:null,awarded:false};
    if(r.direction!=='cabins') result.note='Условия премирования по опалубке пока не утверждены.';
    else if(!p||!['approved','closed'].includes(r.status)) result.note='Премия рассчитывается после утверждения плана.';
    else if(saving==null) result.note='Для расчёта нужны количество сделок, расходы и ориентир стоимости.';
    else {
      result.awarded=r.status==='closed'&&r.fact_verified===true;
      result.bonus=n>=p&&r.quality_confirmed===true?Math.floor((saving+5)/10)/100:0;
      result.note=n<p?'Количество сделок ниже плана.':!r.quality_confirmed?'Качество КП ещё не подтверждено.':
        !saving?'Экономии нет.':!r.fact_verified?'Фактические данные требуют подтверждения.':
        !result.awarded?'Итоговая премия фиксируется после закрытия месяца.':'Премия за месяц зафиксирована.';
    }
    return result;
  }
  function status(r) {
    const key=r.proposal?'proposal':r.status||'draft';
    return `<span class="rm-status rm-${e(key)}">${e(val(labels,key))}</span>`;
  }
  const stat=(title,value)=>`<span class="rm-stat"><small>${e(title)}</small><b>${e(value)}</b></span>`;
  const button=(key,title,style='',attrs='')=>`<button class="btn ${style}" type="button" data-rm="${key}" ${attrs}>${title}</button>`;
  const options=(xs,current)=>xs.map(([v,label])=>`<option value="${e(v)}"${String(current??'')===String(v)?' selected':''}>${e(label)}</option>`).join('');
  const rowMeta=r=>[dir(r.direction),r.assignee_display].filter(Boolean).map(e).join(' · ')+
    ` · <span class="rm-period">${e(period(r))}</span>`;
  function summary(r,children) {
    if(r.kind==='plan') {
      const n=Number(r.statistics?.total)||0,done=Number(r.statistics?.done)||0;
      return n?`<span class="rm-progress"><b>${done} / ${n}</b> задач<progress value="${done}" max="${n}"></progress></span>`:
        children?`<span class="rm-stat"><small>Связанные записи</small><b>${children}</b></span>`:'<small>Нет задач</small>';
    }
    if(r.kind==='goal') return stat('Связанные записи',children);
    const c=calc(r);
    return `<span class="rm-mini">${stat('Ориентир',rub(r.cost_limit))}${stat('Факт / план КП',fmt(r.actual_quotes)+' / '+fmt(r.planned_quotes))}${stat('Стоимость КП',rub(c.price))}</span>`;
  }
  function line(r,children) {
    return `<button type="button" class="rm-row rm-kind-${e(r.kind)}" data-open-entry="${e(r.id)}">
      <span class="rm-main"><strong>${e(r.title)}</strong><small>${rowMeta(r)}</small></span>
      ${status(r)}<span class="rm-summary">${summary(r,children)}</span><span class="rm-arrow" aria-hidden="true">›</span></button>`;
  }
  const filters=()=>({q:'',direction:'',scope:'live',horizon:'',size:24});
  const inScope=(r,scope)=>scope==='all'||(scope==='live'?r.status!=='closed':scope==='proposal'?!!r.proposal:r.status===scope);
  function matching(rows,s,partitions) {
    const q=s.q.toLocaleLowerCase('ru').trim();
    return rows.filter(r=>(!s.direction||r.direction===s.direction)&&(!s.horizon||partitions.get(r.id)===s.horizon)
      &&(!q||[r.title,r.assignee_display,r.outcome,dir(r.direction)].join(' ').toLocaleLowerCase('ru').includes(q)));
  }
  function scopeItems(rows) {
    return Object.entries(scopes).map(([id,label])=>({id,label,count:rows.filter(r=>inScope(r,id)).length}));
  }
  function filterSheet(ctx,kind,s,available) {
    const box=ctx.modal('Фильтры',`<form class="rm-dialog rm-editor" autocomplete="off">
      ${kind==='kpi'?'':dropdown('horizon','Период',[['','Все периоды'],...Object.entries(horizons)],s.horizon)}
      ${dropdown('direction','Направление',[['','Все направления'],...available],s.direction)}
      <div class="rm-actions">${button('clear','Сбросить')}<button class="btn primary" type="submit">Применить</button></div>
    </form>`);
    const form=box.querySelector('form');
    function apply(horizon,direction) {
      Object.assign(s,{horizon,direction,size:24});
      ctx.close();render(ctx,kind);
      ctx.el.querySelector('[data-rm="filters"]')?.focus({preventScroll:true});
    }
    form.querySelector('[data-rm="clear"]').onclick=()=>apply('','');
    form.onsubmit=event=>{
      event.preventDefault();
      apply(form.elements.namedItem('horizon')?.value||'',form.elements.namedItem('direction').value);
    };
  }
  function render(ctx,kind) {
    const rows=entries(ctx).filter(r=>r.kind===kind);
    const children=new Map();
    for(const r of entries(ctx)) if(r.parent_id) children.set(r.parent_id,1+(children.get(r.parent_id)||0));
    const s=state[kind] ||=filters();
    const available=[...new Set(rows.map(r=>r.direction).filter(Boolean))].map(d=>[d,dir(d)]);
    if(s.direction&&!available.some(([v])=>v===s.direction)) s.direction='';
    const partitions=new Map(rows.map(r=>[r.id,horizon(r)]));
    const isKpi=kind==='kpi';
    const applied=[s.horizon,s.direction].filter(Boolean).length;
    ctx.el.innerHTML=`<section class="rm">
      <div class="rm-bar">
        <label class="rm-search">${icon('search')}<input type="search" data-rm-key="q" value="${e(s.q)}" placeholder="Поиск" aria-label="Поиск по названию и ответственному"></label>
        ${button('create',icon('plus')+kinds[kind],'primary')}
      </div>
      <div class="rm-filters">
        ${button('scope',scopes[s.scope],'view-picker','aria-haspopup="dialog"')}
        ${button('filters',icon('filter')+'Фильтры'+(applied?`<b>${applied}</b>`:''),'rm-filter'+(applied?' applied':''),'aria-haspopup="dialog"')}
        <select data-rm-key="scope" aria-label="Статус">${options(Object.entries(scopes),s.scope)}</select>
        ${!isKpi?`<select data-rm-key="horizon" aria-label="Горизонт планирования">${options([['','Все периоды'],...Object.entries(horizons)],s.horizon)}</select>`:''}
        <select data-rm-key="direction" aria-label="Направление">${options([['','Все направления'],...available],s.direction)}</select>
        <button type="button" class="ic" data-rm="help" aria-haspopup="dialog" aria-label="${helpTitles[kind]}" title="${helpTitles[kind]}">${icon('help')}</button>
      </div>
      <div class="rm-results" aria-live="polite"></div></section>`;
    const el=ctx.el.querySelector('.rm'),list=el.querySelector('.rm-results');
    function show(){
      const selected=matching(rows,s,partitions).filter(r=>inScope(r,s.scope));
      if(!selected.length) {
        list.innerHTML=rows.length?`<div class="rm-empty">Совпадений нет ${button('reset','Сбросить фильтры')}</div>`:
          `<div class="rm-empty">${help[kind]}</div>`;return;
      }
      const grouped=new Map();
      for(const row of selected) {
        const name=isKpi?period(row):horizons[partitions.get(row.id)]+' · '+String(row.period_start||'').slice(0,4);
        if(!grouped.has(name)) grouped.set(name,[]);
        grouped.get(name).push(row);
      }
      let left=s.size, html='';
      for(const [name,items] of grouped){
        if(left<=0) break;
        html+=`<section class="rm-group"><h3>${e(name)} <span>${items.length}</span></h3>
          ${items.slice(0,left).map(r=>line(r,children.get(r.id)||0)).join('')}</section>`;
        left-=items.length;
      }
      list.innerHTML=html+(selected.length>s.size?button('more','Показать ещё · '+(selected.length-s.size)):'');
    }
    el.querySelectorAll('[data-rm-key]').forEach(control=>control.addEventListener(control.type==='search'?'input':'change',()=>{
      s[control.dataset.rmKey]=control.value;s.size=24;
      if(control.type==='search')return show();
      render(ctx,kind);
      ctx.el.querySelector(`[data-rm-key="${control.dataset.rmKey}"]`)?.focus({preventScroll:true});
    }));
    el.onclick=event=>{
      const b=event.target.closest('button');
      if(!b) return;
      if(b.dataset.openEntry) return open(ctx,b.dataset.openEntry);
      if(b.dataset.rm==='scope')return ctx.choose({
        title:'Статус',selected:s.scope,items:scopeItems(matching(rows,s,partitions)),
        onSelect:id=>{
          s.scope=id;s.size=24;b.textContent=scopes[id];
          el.querySelector('[data-rm-key="scope"]').value=id;
          show();
        }
      });
      if(b.dataset.rm==='filters')return filterSheet(ctx,kind,s,available);
      if(b.dataset.rm==='help')return ctx.modal(helpTitles[kind],`<p>${help[kind]}</p>`);
      if(b.dataset.rm==='create') return create(ctx,kind);
      if(b.dataset.rm==='more') {s.size+=24;show();}
      if(b.dataset.rm==='reset') {state[kind]=filters();render(ctx,kind);}
    };
    show();
  }
  const para=(title,value)=>value?`<div class="rm-info"><b>${e(title)}</b><p>${e(value)}</p></div>`:'';
  function metrics(r) {
    const c=calc(r);
    return `<div class="rm-metrics">
      ${stat('Ориентир за КП',rub(r.cost_limit))}${stat('Факт за КП',rub(c.price))}
      ${stat('План КП',fmt(r.planned_quotes))}${stat('Факт КП',fmt(r.actual_quotes))}
      ${stat('Бюджет',rub(r.budget))}${stat('Расходы',rub(r.actual_cost))}
      ${stat('Выполнение плана',c.percent==null?'—':fmt(c.percent)+' %')}${stat('Экономия',rub(c.savings))}
      ${r.direction==='cabins'?stat(c.awarded?'Итоговая премия':'Расчёт премии',rub(c.bonus)):''}
      ${stat('Проверка факта',r.fact_verified?'Подтверждён':'Не подтверждён')}
      </div>
      <p class="rm-note">${e(c.note)}</p>
      <details class="rm-help"><summary>Порядок расчёта</summary>
      <p>${help.kpi} Экономия равна разнице между нормативом на фактическое количество сделок и расходами, если она положительная.</p>
      ${r.direction==='cabins'?'<p>Премия составляет 10% экономии при выполнении утверждённого плана по количеству и подтверждении качества КП. Итог фиксируется при закрытии месяца после проверки факта.</p>':''}</details>`;
  }
  function description(ctx,r,canDelegate=false,compact=false) {
    const parent=byId(ctx,r.parent_id);
    const fold=compact&&(r.measure||r.items?.length||r.authority);
    return `<div class="rm-desc">
      <h3>${e(r.title)}</h3><div class="rm-meta">${rowMeta(r)}</div>
      ${parent?`<button class="rm-parent" data-id="${e(parent.id)}" type="button">↑ ${kinds[parent.kind]} · ${e(parent.title)}</button>`:''}
      ${r.kind==='kpi'?metrics(r):''}
      ${para('Ожидаемый результат',r.outcome)}
      ${fold?'<details class="rm-help"><summary>Пункты и условия проверки</summary><div class="rm-desc">':''}
      ${para('Как проверить',r.measure)}
      ${r.items?.length?`<ol>${r.items.map((x,i)=>`<li><strong>${e(typeof x==='string'?x:x?.title)}</strong>${canDelegate?` <button type="button" class="rm-parent" data-rm="delegate" data-item="${i}">＋ В задачу</button>`:''}${x?.expected_result?`<p>${e(x.expected_result)}</p>`:''}</li>`).join('')}</ol>`:''}
      ${para('Полномочия и условия',r.authority)}
      ${fold?'</div></details>':''}
    </div>`;
  }
  function weeklyTasks(plan,rows) {
    const groups=new Map();
    const day=t=>t.due_date||t.followup_date||'';
    const sorted=rows.filter(t=>t.status!=='archived').sort((a,b)=>
      Number(!day(a))-Number(!day(b))||day(a).localeCompare(day(b))||String(a.assignee_display).localeCompare(String(b.assignee_display),'ru'));
    for(const t of sorted) {
      const d=day(t);
      let label;
      if(!d) label='Без даты';
      else if(d<plan.period_start) label='До начала месяца';
      else if(d>plan.period_end) label='Подведение итогов';
      else {
        const [mon,sun]=range(d,'week');
        const a=mon<plan.period_start?plan.period_start:mon,b=sun>plan.period_end?plan.period_end:sun;
        label=a===b?date(a):date(a)+' – '+date(b);
      }
      if(!groups.has(label)) groups.set(label,[]);
      groups.get(label).push(t);
    }
    if(!groups.size)return '';
    const names={assigned:'Новая',in_progress:'В работе',submitted:'На проверке',done:'Выполнена'};
    let firstPending=true;
    const sections=Array.from(groups,([label,items])=>{
      const done=items.filter(t=>t.status==='done').length;
      const next=firstPending&&done<items.length;
      if(next)firstPending=false;
      return `<details${next&&items.length<=4?' open':''}>
        <summary><span>${done} / ${items.length}</span>${e(label)}</summary>
        ${items.map(t=>`<button type="button" class="rm-week-task" data-task="${e(t.id)}">
          <span><strong>${e(t.title)}</strong><small>${e(t.assignee_display)} · ${e(names[t.status]||'—')}</small></span>
          <span>${t.due_date?'':t.followup_date?'<small>Контроль</small>':''}${day(t)?e(date(day(t))):'Без срока'}</span>
        </button>`).join('')}</details>`;
    });
    return `<div class="rm-weeks-head"><strong>Задачи по неделям</strong><span>Выполнено</span></div>${sections.join('')}`;
  }
  async function loadWeeks(ctx,slot,r) {
    try {
      const data=await ctx.api('task.list',{filter:'all',plan_id:r.id,sort:'due',page:1,limit:25});
      if(!slot.isConnected||!data.total||data.total>25||data.rows?.length!==data.total)return;
      const html=weeklyTasks(r,data.rows);
      if(html){slot.innerHTML=html;slot.hidden=false;}
    } catch {
      if(slot.isConnected){
        slot.textContent='Не удалось обновить разбивку по неделям. Откройте список задач.';
        slot.hidden=false;
      }
    }
  }
  function open(ctx,id) {
    const r=byId(ctx,id);
    if(!r) return ctx.toast('Запись недоступна');
    const kids=attached(ctx,id);
    const kpi=r.kind==='kpi', proposal=!!r.proposal, current=r.status||'draft';
    const closed=current==='closed';
    const weeks=r.kind==='plan'&&horizon(r)==='month'&&r.statistics?.total>0&&r.statistics.total<=25;
    const incomplete=kpi&&(!r.planned_quotes||!r.cost_limit||r.budget==null);
    const canApprove=(current==='draft'||proposal)&&!incomplete;
    const canClose=current==='approved'&&!proposal&&r.period_end<ctx.today&&(!kpi||r.fact_verified&&r.actual_quotes!=null&&r.actual_cost!=null);
    const box=ctx.modal(kinds[r.kind],`<section class="rm-dialog">
      <div class="rm-heading">${status(r)}<span>${horizons[horizon(r)]}</span></div>
      ${description(ctx,r,r.kind==='plan'&&!closed,weeks||(!proposal&&!kpi&&(kids.length>0||r.items?.length>3)))}
      ${proposal?`<div class="rm-proposal"><strong>Предложенные изменения</strong>
        <p>До утверждения действуют прежние условия.</p>${para('Основание',r.proposal.reason)}
        ${description(ctx,{...r.proposal,kind:r.kind})}</div>`:''}
      ${(ctx.workspace.projects||[]).filter(p=>p.plan_id===r.id).map(p=>`<a class="rm-parent" href="${root.Projects.join(p.id)}" data-pj-link>↗ Проект · ${e(p.title)}</a>`).join('')}
      ${weeks?'<div class="rm-weeks" hidden></div>':''}
      ${r.kind==='plan'?`<div class="rm-taskbar">
        ${r.statistics?.total?button('tasks','Задачи · '+fmt(r.statistics.done||0)+' / '+fmt(r.statistics.total)):''}
        ${!closed?button('task','＋ Добавить задачу'):''}</div>`:''}
      ${kids.length?`<details class="rm-children"${kids.length<=3?' open':''}><summary>Связанные записи · ${kids.length}</summary>
        ${kids.map(child=>`<button type="button" class="rm-child" data-id="${e(child.id)}"><span>${e(child.title)}<small>${kinds[child.kind]} · ${period(child)}</small></span><b>›</b></button>`).join('')}</details>`:''}
      ${!kpi&&!closed?`<div class="rm-taskbar">${button('child','＋ План на период')}${button('metric','＋ Показатель')}</div>`:''}
      ${incomplete?`<p class="rm-note">Для утверждения заполните план КП, ориентир стоимости и бюджет.</p>`:''}
      ${!closed?`<div class="rm-actions">
        ${button('edit',current==='draft'?'Изменить':kpi?'Внести факт':proposal?'Править изменения':'Предложить изменения')}
        ${proposal?button('reject','Отклонить','danger'):''}
        ${canApprove?button('approve',proposal?'Утвердить изменения':'Утвердить','primary'):''}
        ${canClose?button('close','Закрыть период','primary'):''}
      </div>`:''}</section>`);
    const host=box.querySelector('.rm-dialog');
    if(weeks)loadWeeks(ctx,host.querySelector('.rm-weeks'),r);
    host.onclick=event=>{
      const b=event.target.closest('button');
      if(!b){if(event.target.closest('[data-pj-link]'))ctx.close();return;}
      if(b.dataset.task) return ctx.openTask(b.dataset.task);
      if(b.dataset.id) return open(ctx,b.dataset.id);
      switch(b.dataset.rm){
        case 'edit':return edit(ctx,r.kind,r);
        case 'tasks':ctx.close();return ctx.listTasks('all',id);
        case 'task':ctx.close();return ctx.newTask(id);
        case 'delegate':ctx.close();return ctx.newTask(id,r.items[Number(b.dataset.item)]);
        case 'child':return create(ctx,'plan',id);
        case 'metric':return create(ctx,'kpi',id);
        case 'reject':case 'approve':case 'close':return confirmAction(ctx,r,b.dataset.rm);
      }
    };
  }
  const actionText={approve:'Утвердить',reject:'Отклонить изменения',close:'Закрыть период'};
  const message={save:'Изменения сохранены',approve:'Утверждено',reject:'Изменения отклонены',close:'Период закрыт'};
  function issue(host,text) {
    const alert=host.querySelector('[role="alert"]');
    alert.textContent=text;alert.scrollIntoView?.({block:'nearest'});
  }
  async function save(ctx,host,action,payload) {
    if(host.dataset.busy==='yes') return;
    host.dataset.busy='yes';
    const controls=Array.from(host.querySelectorAll('button:not(:disabled)'));
    controls.forEach(b=>b.disabled=true);
    try {
      const result=await ctx.mutate('entry.'+action,payload);
      if(host.isConnected) ctx.close();
      ctx.toast(message[action]);
      const id=result?.id||payload.id;
      if(id&&byId(ctx,id)&&action!=='close') open(ctx,id);
    } catch(err) {
      host.dataset.busy='';
      controls.forEach(b=>b.disabled=false);
      if(host.isConnected) issue(host,err.message||'Запись не сохранена');
      else ctx.toast(err.message||'Запись не сохранена');
    }
  }
  function confirmAction(ctx,r,action) {
    const record=action==='approve'&&r.proposal?r.proposal:r;
    const note=action==='close'?'После закрытия периода изменить запись будет нельзя.':
      action==='reject'?'Текущая версия останется в силе. Предложенные изменения будут отклонены.':
      r.proposal?'Предложенные условия заменят действующую версию.':
      r.kind==='kpi'?'После утверждения можно будет ввести факт. Бюджет, норматив и план КП будут зафиксированы.':'После утверждения изменения потребуют повторного согласования.';
    const box=ctx.modal(actionText[action]+'?',`<section class="rm-dialog">
      <h3>${e(record.title)}</h3><span class="rm-meta">${period(record)}</span>
      <p>${note}</p><p role="alert"></p>
      <div class="rm-actions">${button('back','Назад')}${button('confirm',actionText[action],action==='reject'?'danger':'primary')}</div>
    </section>`);
    const panel=box.querySelector('.rm-dialog');
    panel.querySelector('[data-rm="back"]').onclick=()=>open(ctx,r.id);
    panel.querySelector('[data-rm="confirm"]').onclick=()=>save(ctx,panel,action,{id:r.id,version:r.version});
  }
  function field(name,label,value='',attrs='') {
    return `<div class="field"><label for="rm-${name}">${label}</label><input id="rm-${name}" name="${name}" value="${e(value)}" ${attrs}></div>`;
  }
  function area(name,label,value,attrs='') {
    return `<div class="field"><label for="rm-${name}">${label}</label><textarea rows="2" maxlength="4000" id="rm-${name}" name="${name}" ${attrs}>${e(value)}</textarea></div>`;
  }
  function dropdown(name,label,choices,value) {
    return `<div class="field"><label for="rm-${name}">${label}</label><select name="${name}" id="rm-${name}">${options(choices,value)}</select></div>`;
  }
  const inputNum=(name,label,value,integer=false,min=0)=>field(name,label,value,
    `type="number" step="${integer?'1':'0.01'}" min="${min}" max="${integer?1000000:1000000000000}" inputmode="${integer?'numeric':'decimal'}" placeholder="Не задано"`);
  function itemFields(x) {
    const title=typeof x==='string'?x:x?.title;
    return `<div class="rm-item">
      <input name="item_title" maxlength="400" value="${e(title)}" aria-label="Пункт плана" placeholder="Что сделать">
      ${button('remove','×','','aria-label="Удалить пункт"')}
      <textarea name="item_result" rows="2" maxlength="3000" aria-label="Ожидаемый результат по пункту" placeholder="Что получим по итогам">${e(x?.expected_result)}</textarea>
    </div>`;
  }
  function baseDoc(r) {
    return Object.fromEntries(Object.entries(r||{}).filter(([k])=>!['status','id','kind','proposal','version','statistics'].includes(k)));
  }
  function edit(ctx,kind,current=null,parentId=null) {
    const kpi=kind==='kpi',facts=kpi&&current?.status==='approved';
    const revision=!kpi&&current?.status==='approved';
    const r=current?.proposal||current||{};
    const pid=r.parent_id||parentId||'';
    const parent=byId(ctx,pid);
    const [start,end]=current?[r.period_start,r.period_end]:defaultRange(ctx,kind,parent);
    const horizonType=horizon({period_start:start,period_end:end});
    const direction=r.direction||(kpi?(['cabins','formwork'].includes(parent?.direction)?parent.direction:'cabins'):parent?.direction||'marketing');
    const choices=kpi?[['cabins',dir('cabins')],['formwork',dir('formwork')]]:Object.entries(directions);
    if(!choices.some(([key])=>key===direction)) choices.push([direction,dir(direction)]);
    const related=entries(ctx).filter(item=>item.kind!=='kpi'&&item.id!==current?.id&&(item.status!=='closed'||item.id===pid)&&
      !(kind==='goal'&&item.kind!=='goal')&&(!current||item.parent_id!==current.id));
    const who=r.assignee_display||'';
    const people=[...new Set(['Я',...(ctx.workspace.people||[]).map(x=>x.name),who].filter(Boolean))].map(x=>[x,x]);
    const caption=facts?'Фактические данные':revision?'Изменения к утверждённой версии':current?'Изменить черновик':kinds[kind]+' · создание';
    const defaults=kpi?'Стоимость сделки с переданным клиенту КП':'';
    const normal=`
      ${field('title','Название',r.title??defaults,'maxlength="200" required')}
      ${dropdown('parent_id',kind==='goal'?'Связанное обязательство':'Связь с обязательством или планом',
        [['','Без привязки'],...related.map(x=>[x.id,x.title+' · '+period(x)])],pid)}
      <div class="rm-two rm-assignment">${dropdown('direction','Направление',choices,direction)}
      ${dropdown('assignee_display','Ответственный',[['','Не назначен'],...people],who)}</div>
      ${kpi?field('month','Месяц',start.slice(0,7),'type="month" required'):
        dropdown('horizon','Период',Object.entries(horizons),horizonType)}
      <div class="rm-two">
        ${field('period_start','С',start,'type="date" required'+(kpi?' readonly':''))}
        ${field('period_end','По',end,'type="date" required'+(kpi?' readonly':''))}
      </div>
      ${kpi?`<div class="rm-two">
        ${inputNum('planned_quotes','План сделок с КП',r.planned_quotes,true,1)}
        ${inputNum('cost_limit','Ориентир за КП, ₽',current?r.cost_limit:3500,false,0.01)}
      </div>${inputNum('budget','Бюджет на месяц, ₽',r.budget)}
        <p class="rm-note">Сохраните черновик. Для утверждения нужны все три значения. Факт можно внести после утверждения.</p>`:
        `${area('outcome','Ожидаемый результат',r.outcome,'required placeholder="Что изменится для компании"')}
        ${area('measure','Как проверим',r.measure,'placeholder="Показатель, целевое значение и источник данных"')}
        ${area('authority','Полномочия и условия',r.authority)}
        <div class="rm-items"><b>${kind==='goal'?'Состав обязательства':'Пункты плана'}</b>
          <div class="rm-item-list">${(r.items||[]).map(itemFields).join('')}</div>
          ${button('add','＋ Добавить пункт')}
        </div>
        ${revision?area('reason','Основание для изменений',current.proposal?.reason||'','required'):''}`}
    `;
    const factFields=`<h3>${e(r.title)}</h3><span class="rm-meta">${rowMeta(r)}</span>
      <div class="rm-metrics">${stat('План КП',fmt(r.planned_quotes))}${stat('Бюджет',rub(r.budget))}${stat('Ориентир',rub(r.cost_limit))}</div>
      <div class="rm-two">${inputNum('actual_quotes','Сделок с КП',r.actual_quotes,true)}
      ${inputNum('actual_cost','Расходы, ₽',r.actual_cost)}</div>
      <label class="rm-check"><input type="checkbox" name="quality_confirmed" ${r.quality_confirmed?'checked':''}>Качество КП проверено</label>
      <label class="rm-check"><input type="checkbox" name="fact_verified" ${r.fact_verified?'checked':''}>Фактические данные подтверждены</label>`;
    const box=ctx.modal(caption,`<form class="rm-dialog rm-editor" autocomplete="off">${facts?factFields:normal}
      <p role="alert"></p>
      <div class="rm-actions">${button('cancel','Отмена')}<button type="submit" class="btn primary">${revision?'Предложить':current?'Сохранить':'Сохранить черновик'}</button></div>
    </form>`);
    const form=box.querySelector('form.rm-editor'),input=name=>form.elements.namedItem(name);
    const val=name=>input(name).value.trim();
    const num=name=>val(name)===''?null:Number(val(name));
    function setDates(rng) {
      if(!rng) return;
      input('period_start').value=rng[0];
      input('period_end').value=rng[1];
      if(kpi) input('month').value=rng[0].slice(0,7);
      else input('horizon').value=horizon({period_start:rng[0],period_end:rng[1]});
    }
    form.onchange=event=>{
      const name=event.target.name;
      if(facts) {
        if(name!=='fact_verified') input('fact_verified').checked=false;
        if(name==='actual_quotes') input('quality_confirmed').checked=false;
        return;
      }
      if(name==='parent_id') {
        const chosen=byId(ctx,val(name));
        if(chosen&&(val('period_start')<chosen.period_start||val('period_end')>chosen.period_end)) setDates(defaultRange(ctx,kind,chosen));
      } else if(name==='horizon'||name==='period_start') setDates(range(val('period_start'),val('horizon')));
      else if(name==='period_end') input('horizon').value=horizon({period_start:val('period_start'),period_end:val('period_end')});
      else if(name==='month') setDates(range(val(name)+'-01','month'));
    };
    form.onclick=event=>{
      const b=event.target.closest('button');
      if(!b) return;
      if(b.dataset.rm==='cancel') return current?open(ctx,current.id):ctx.close();
      if(b.dataset.rm==='remove') b.closest('.rm-item').remove();
      if(b.dataset.rm==='add') {
        const items=form.querySelector('.rm-item-list');
        items.insertAdjacentHTML('beforeend',itemFields({}));
        items.lastElementChild.querySelector('input').focus();
      }
    };
    form.onsubmit=event=>{
      event.preventDefault();event.stopPropagation();
      const doc=baseDoc(r);
      if(facts) {
        doc.actual_quotes=num('actual_quotes');doc.actual_cost=num('actual_cost');
        doc.quality_confirmed=input('quality_confirmed').checked;
        doc.fact_verified=input('fact_verified').checked;
        if(doc.fact_verified&&(doc.actual_cost==null||doc.actual_quotes==null)) return issue(form,'Для подтверждения нужны фактические расходы и количество КП.');
      } else {
        for(const key of ['title','period_start','period_end','direction','assignee_display','parent_id']) doc[key]=val(key)||null;
        if(!doc.title) return issue(form,'Введите название.');
        if(doc.period_start>doc.period_end) return issue(form,'Окончание периода должно быть не раньше начала.');
        const anchor=byId(ctx,doc.parent_id);
        if(anchor&&(doc.period_start<anchor.period_start||doc.period_end>anchor.period_end)) return issue(form,'Выберите период в пределах '+period(anchor)+'.');
        if(current&&attached(ctx,current.id).some(child=>child.period_start<doc.period_start||child.period_end>doc.period_end)) return issue(form,'В новый период не входят все связанные планы и показатели.');
        if(kpi) {
          for(const k of ['planned_quotes','cost_limit','budget']) doc[k]=num(k);
          if(entries(ctx).some(other=>other.kind==='kpi'&&other.id!==current?.id&&other.direction===doc.direction&&
            other.period_start===doc.period_start&&(other.assignee_display||null)===doc.assignee_display)) return issue(form,'Показатель по этому направлению и ответственному за месяц уже есть.');
        } else {
          doc.outcome=val('outcome');doc.measure=val('measure')||null;doc.authority=val('authority')||null;
          if(!doc.outcome) return issue(form,'Опишите ожидаемый результат.');
          doc.items=Array.from(form.querySelectorAll('.rm-item'),row=>({
            title:row.querySelector('input').value.trim(),expected_result:row.querySelector('textarea').value.trim()
          })).filter(x=>x.title||x.expected_result);
          if(doc.items.some(x=>!x.title)) return issue(form,'Назовите каждый пункт плана.');
          if(revision) {
            doc.reason=val('reason');
            if(!doc.reason) return issue(form,'Укажите основание для изменений.');
          }
        }
      }
      return save(ctx,form,'save',{...(current?{id:current.id,version:current.version}:{}),kind,document:doc});
    };
  }
  const create=(ctx,kind,parentId)=>edit(ctx,kind,null,parentId);
  root.Roadmap={render,open,create};
  if(typeof module!=='undefined'&&module.exports) module.exports={horizon,range,calc,baseDoc,defaultRange,line,weeklyTasks,open,matching,scopeItems};
})(typeof window==='undefined'?globalThis:window);
