(function(root){
 'use strict';
 const status={draft:'Черновик',active:'В работе',paused:'Пауза',done:'Завершён',archived:'В архиве'};
 const taskState={assigned:'Новая',opened:'Открыта',in_progress:'В работе',submitted:'На проверке',done:'Принята',archived:'В архиве'};
 const str=value=>String(value??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const dt=v=>v?str(v.split('-').reverse().join('.')):'Без срока';
 const rub=v=>v==null?'Не указан':Number(v).toLocaleString('ru-RU')+' ₽';
 const paths={arrow:'m9 6 6 6-6 6',back:'m15 6-6 6 6 6',edit:'M15 5l4 4M4 20l5-1L21 7l-4-4L5 15z',gantt:'M3 3v18h18M6 6h6v2H6zM10 11h7v2h-7zM14 16h7v2h-7z',stages:'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',card:'M5 3h10l4 4v14H5zM9 10h6m-6 4h6m-6 4h3',hist:'M3 4v6h6M4 10a8 8 0 1 1 1 8m7-11v5l3 2',plus:'M5 12h14M12 5v14',graph:'M4 5h6v4H4zM14 15h6v4h-6zM7 9v8h7',flag:'M5 21V4m0 1c5-5 9 5 15 0v9c-6 5-10-5-15 0'};
 const icon=k=>`<svg class="pi" viewBox="0 0 24 24" aria-hidden="true"><path stroke-width="1.8" d="${paths[k]}"/></svg>`;
 const join=(id,view='')=>'#projects/'+encodeURIComponent(id)+(view?'/'+view:'');
 const visible=p=>p.status!=='archived'&&p.status!=='done';
 const nextDate=t=>t?.due_date?(t.due_label||dt(t.due_date)):t?.followup_date?'Контроль '+dt(t.followup_date):'Без срока';
 const ready=t=>['submitted','done'].includes(t?.status);
 const delay=(a,b)=>a&&b?Math.round((Date.parse(a)-Date.parse(b))/86400000):0;
 const diff=(a,b)=>{const n=delay(a,b);return n?(n>0?'+':'')+n+' дн.':'Без переноса'};
 const walk=p=>p.stages.flatMap(g=>g.items);
 const linked=(workspace,id)=> (workspace.projects||[]).filter(p=>p.stages.some(g=>g.items.some(i=>i.task_id===id)));
 function analyse(p,today){
   const links=walk(p),task=new Map(p.tasks.map(t=>[t.id,t])),items=new Map(links.map(i=>[i.task_id,i])),risks=new Map(),busy=new Set();
   function assess(id){
     if(risks.has(id))return risks.get(id);
     const t=task.get(id),item=items.get(id);
     if(!t||!item||busy.has(id))return {risk:true,waiting:false,late:false,reason:'Проверьте связь с задачей',invalid:true,slip:0};
     busy.add(id);
     const late=!!(t.due_date&&t.due_date<today&&!ready(t)&&t.status!=='archived');
     const deps=item.depends.filter(x=>task.get(x)?.status!=='done');
     let slip=late?delay(today,t.due_date):0;
     let reason='',waiting=deps.length>0,invalid=false;
     if(!ready(t)){
       if(!t.due_date)reason=t.followup_date?'Нужно назначить срок':'Не определён срок';
       else if(t.due_date<item.start)reason='Начало позже срока';
       else if(t.due_date>p.due)reason='Срок выходит за пределы проекта';
       else if(item.start<p.start)reason='Начало раньше проекта';
       if(t.status==='archived'){reason='Задача в архиве';invalid=true}
       for(const dep of deps){
         const r=assess(dep),other=task.get(dep);
         if(!other?.due_date||r.invalid){reason='Проверьте предыдущую задачу';invalid=true;continue}
         // Only forecast risk. Never move a successor's real date.
         const offset=Math.max(delay(other.due_date,item.start)+1+r.slip,delay(today,item.start)+1);
         if(offset>0){
           slip=Math.max(slip,offset);
           if(!reason)reason='Зависит от «'+other.title+'»';
         }
       }
     }
     if(late)reason='Срок прошёл '+(t.due_label||dt(t.due_date));
     if(ready(t))waiting=false;
     const r={late,risk:!!reason&&!late,reason,waiting,invalid,slip};
     busy.delete(id);risks.set(id,r);return r;
   }
   for(const {task_id:id} of links)risks.set(id,assess(id));
   const flagged=links.filter(i=>risks.get(i.task_id).late||risks.get(i.task_id).risk);
   const count=links.length,done=links.filter(i=>task.get(i.task_id)?.status==='done').length;
   const pending=links.map(i=>task.get(i.task_id)).filter(t=>t&&!['done','archived'].includes(t.status)).sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999'));
   const next=pending.find(t=>t.status==='submitted')||pending.find(t=>!risks.get(t.id).waiting)||pending[0];
   const late=flagged.filter(i=>risks.get(i.task_id).late).length;
   return {risks,task,items,count,done,flagged,late,next,percent:count?Math.round(done*100/count):0};
 }
 const badge=p=>`<span class="pj-label pj-${str(p.status)}">${str(status[p.status]||'План')}</span>`;
 const activity=a=>`<span class="pj-count"><b>${a.done} / ${a.count}</b><progress value="${a.done}" max="${a.count||1}" aria-label="Принято задач"></progress></span>`;
 const openEdit=(ctx,p,taskId)=>root.ProjectEditor.open(ctx,p,{taskId,afterSave:id=>{if(!p||id!==p.id)location.hash=join(id);}});
 function summary(p,today){
   const a=analyse(p,today);
   const note=a.flagged.length?'Требуют внимания · '+a.flagged.length:a.next?nextDate(a.next)+' · '+str(a.next.assignee_display):str(status[p.status]);
   return `<a class="line-main pj-overview" href="${join(p.id)}"><span class="copy"><strong>${str(p.title)}</strong><small>${note}</small></span>${activity(a)}${icon('arrow')}</a>`;
 }
 const labels={current:'Текущие',attention:'Под угрозой',done:'Завершённые',archived:'Архив'};
 let q='',scope='current',lastScope='current';
 const stageState=new Map();
 function list(ctx,all){
   const host=ctx.el;
   host.innerHTML=`<section class="pj"><div class="pj-tools">
    <label class="pj-search"><svg class="pi" viewBox="0 0 24 24" aria-hidden="true" stroke-width="1.8"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg>
    <input type="search" aria-label="Поиск проектов" placeholder="Поиск проектов" maxlength="160" value="${str(q)}"></label>
    <button class="btn primary" data-new aria-label="Создать проект">${icon('plus')} Проект</button></div>
    <div class="pj-filter" role="group" aria-label="Отбор проектов">
      <button type="button" class="view-picker" aria-haspopup="dialog" data-select-scope></button>
      ${Object.entries(labels).map(([k,n])=>`<button type="button" data-scope="${k}">${n}${k==='attention'?'<span data-risk-count></span>':''}</button>`).join('')}
    </div>
    <div class="pane pj-list"></div></section>`;
   const section=host.querySelector('.pj'),el=section.querySelector('.pj-list');
   const data=all.map(p=>[p,analyse(p,ctx.today)]).sort((a,b)=>b[1].flagged.length-a[1].flagged.length||a[0].due.localeCompare(b[0].due));
   const match=(filter,p,a)=>filter==='current'?visible(p):filter==='attention'?visible(p)&&a.flagged.length:p.status===filter;
   const selector=section.querySelector('[data-select-scope]');
   const warning=section.querySelector('[data-risk-count]');
   let size=25,filters=[];
   function select(id){
     if(id!=='attention')lastScope=id;
     scope=id;size=25;show();
   }
   function show(){
     const query=q.trim().toLowerCase();
     const found=data.filter(([p])=>[p.title,p.owner,p.goal].join(' ').toLowerCase().includes(query));
     filters=Object.entries(labels).map(([id,label])=>{
       const count=found.filter(([p,a])=>match(id,p,a)).length;
       return {id,label,count,danger:id==='attention'&&count>0};
     });
     const urgent=filters.find(f=>f.id==='attention').count;
     warning.textContent=String(urgent);
     warning.hidden=!urgent;
     selector.textContent=labels[lastScope];
     selector.setAttribute('aria-pressed',String(scope!=='attention'));
     for(const b of section.querySelectorAll('[data-scope]')){
       b.setAttribute('aria-pressed',String(b.dataset.scope===scope));
     }
     const rows=found.filter(([p,a])=>match(scope,p,a));
     el.innerHTML=rows.slice(0,size).map(([p,a])=>`<div class="pj-summary">
      <a class="pj-go" href="${join(p.id)}"><span class="pj-stretch"><strong>${str(p.title)}</strong><small>${str(p.owner)} · ${dt(p.start)} – ${dt(p.due)}</small></span>
      ${badge(p)}${activity(a)}<span class="pj-next">${a.flagged.length?`<b class="pj-bad">Требуют внимания · ${a.flagged.length}</b>`:a.next?`${nextDate(a.next)} · ${str(a.next.assignee_display)}`:'Нет открытых задач'}${a.next?`<small>${str(a.next.title)}</small>`:''}</span></a>
      <a class="pj-link" href="${join(p.id,'gantt')}" title="Диаграмма Ганта" aria-label="Диаграмма Ганта · ${str(p.title)}">${icon('gantt')}<span>Гант</span></a></div>`).join('')+
      (rows.length>size?'<button class="pj-more" data-more>Показать ещё</button>':rows.length?'':`<p class="hint">${all.length?'Нет проектов по выбранным условиям.':'Создайте проект и добавьте в него задачи из плановика.'}</p>`);
   }
   section.querySelector('input').oninput=e=>{q=e.target.value;size=25;show()};
   section.onclick=ev=>{
     const b=ev.target.closest('button');if(!b)return;
     if(b.hasAttribute('data-new'))return openEdit(ctx,null);
     if(b.hasAttribute('data-more')){size+=25;show()}
     if(b.hasAttribute('data-select-scope'))return ctx.choose({title:'Проекты',items:filters,selected:scope,onSelect:select});
     if(b.dataset.scope)select(b.dataset.scope===scope&&scope==='attention'?lastScope:b.dataset.scope);
   };
   show();
 }
 function stages(p,a){
   let first=true;
   return p.stages.map((s,ix)=>{
     const rows=s.items,done=rows.filter(i=>a.task.get(i.task_id)?.status==='done').length;
     const warn=rows.some(i=>a.risks.get(i.task_id).risk||a.risks.get(i.task_id).late);
     const key=p.id+'/'+s.id;
     const start=rows.map(i=>i.start).sort()[0],end=rows.map(i=>a.task.get(i.task_id)?.due_date).filter(Boolean).sort().at(-1);
     const expanded=stageState.get(key)??(warn||first&&done<rows.length||rows.some(i=>i.task_id===a.next?.id));
     if(done<rows.length)first=false;
     return `<details class="pj-group" data-group="${str(key)}" ${expanded?'open':''}>
       <summary><span class="pj-stage-no">${String(ix+1).padStart(2,'0')}</span><span class="pj-stretch">
       <strong>${str(s.title)}</strong><small>${start?(end?dt(start)+' – '+dt(end):'С '+dt(start)):'Пока без задач'}</small></span>
       <b class="${warn?'pj-bad':''}">${done} / ${rows.length}</b>${icon('arrow')}</summary>
       ${rows.map(item=>{
         const t=a.task.get(item.task_id);
         if(!t)return '<p class="hint">Задача недоступна. Уточните связи в редакторе.</p>';
         const flag=a.risks.get(t.id);
         const names=item.depends.filter(id=>a.task.get(id)?.status!=='done').map(id=>a.task.get(id)?.title).filter(Boolean);
         const info=flag.reason||(flag.waiting?(names.length>1?'После задач «':'После задачи «')+names.join('», «')+'»':'');
         return `<div class="pj-task ${flag.late||flag.risk?'pj-warn':''}">
          <button data-pj-task="${str(t.id)}"><span class="pj-stretch"><strong>${str(t.title)}</strong><small>${str(t.assignee_display)} · ${str(taskState[t.status==='assigned'&&t.assignee_display!=='Я'&&(t.display_status==='opened'||t.first_opened_at)?'opened':t.status])}${t.progress?.total?' · '+t.progress.completed+' / '+t.progress.total:''}</small>
          ${info?`<small class="pj-dep">${icon('graph')}<span title="${str(info)}">${str(info)}</span></small>`:''}</span>${t.due_date?`<time>${str(t.due_label||dt(t.due_date))}</time>`:t.followup_date&&!ready(t)&&t.status!=='archived'?`<time><span>Контроль</span> ${dt(t.followup_date)}</time>`:!flag.reason?'<time>Без срока</time>':''}</button>
          <button class="ic" data-schedule="${str(t.id)}" aria-label="Изменить график · ${str(t.title)}" title="Начало и зависимости">${icon('edit')}</button></div>`;
       }).join('')}
     </details>`;
   }).join('')||'<p class="hint">Добавьте этапы и задачи через «Изменить».</p>';
 }
 function card(ctx,p,a){
   const plan=ctx.workspace.planning.find(x=>x.id===p.plan_id);
   const people=[...new Set([p.owner,...p.tasks.map(t=>t.assignee_display)])];
   const kv=(k,v)=>`<div class="pj-field"><small>${str(k)}</small><p>${str(v||'—')}</p></div>`;
   const base=p.baseline;
   return `<section class="pane pj-card">
   ${kv('Цель проекта',p.goal)}${kv('Критерий завершения',p.result)}
   <div class="pj-split">${kv('Руководитель',p.owner)}${kv('Участники',people.join(', '))}</div>
   <div class="pj-split">${kv('Бюджет',rub(p.budget))}${kv('Фактические расходы',rub(p.spent))}</div>
   ${base?`<div class="pj-split">${kv('Первоначальный график',dt(base.start)+' – '+dt(base.due))}${kv('Сдвиг срока проекта',diff(p.due,base.due))}</div>`:''}
   ${p.notes?kv('Условия и решения',p.notes):''}
   ${plan?`<button class="pj-plan" data-parent="${str(plan.id)}">${str(plan.title)} ${icon('arrow')}</button>`:''}
   </section>`;
 }
 async function history(ctx,p,slot){
   slot.innerHTML='<p class="hint">Загружаем историю…</p>';
   try{
     const {rows}=await ctx.api('project.history',{id:p.id});
     if(!slot.isConnected)return;
     slot.innerHTML=`<div class="pane pj-log">${rows.map(r=>`<div>
     <small>${str(new Date(r.at).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'short',timeStyle:'short'}))} МСК · ${str(r.initiator)}</small>
     <strong>${str(r.title||p.title)}</strong><p>${str(r.reason)}</p>
     ${r.after&&r.before!==r.after?`<div class="pj-after">${r.before?str(r.before)+' → ':''}${str(r.after)}</div>`:''}
     </div>`).join('')||'<p class="hint">Пока нет изменений.</p>'}</div>`;
   }catch(error){if(slot.isConnected)slot.innerHTML=`<p class="hint">${str(error.message)}</p>`}
 }
 function detail(ctx,p,mode){
   const a=analyse(p,ctx.today);
   const host=ctx.el;
   const views={stages:'Этапы',gantt:'Гант',card:'Карточка',hist:'История'};
   const view=Object.hasOwn(views,mode)?mode:root.matchMedia('(min-width: 760px)').matches?'gantt':'stages';
   const extra=view==='card'||view==='hist';
   document.title=p.title+' · Проекты';
   const next=a.next;
   host.innerHTML=`<section class="pj pj-detail" data-view="${view}">
     <div class="pj-head"><a href="#projects">${icon('back')} Все проекты</a><button type="button" class="btn" data-edit-project>${icon('edit')} Изменить</button></div>
     <div class="pj-banner"><div class="pj-main"><h2>${str(p.title)}</h2><div class="pj-sub"><span>${str(status[p.status])}</span> · ${str(p.owner)} · ${dt(p.start)} – ${dt(p.due)}</div></div>
     <div class="pj-metrics"><span><small>Принято</small><b>${a.done} / ${a.count}</b></span>
     <button data-alerts="late" ${a.late?'class="pj-hot"':'disabled'}><small>Просрочено</small><b>${a.late}</b></button>
     <button data-alerts="risk" ${a.flagged.length>a.late?'class="pj-hot"':'disabled'}><small>Под угрозой</small><b>${a.flagged.length-a.late}</b></button></div>
     <progress max="${a.count||1}" value="${a.done}" aria-label="Принято задач"></progress></div>
     ${next?`<button class="pj-todo" data-pj-task="${str(next.id)}">${icon('flag')}<b>${next.status==='submitted'?'На проверке':nextDate(next)} · ${str(next.assignee_display)}</b><span>${str(next.title)}</span>${icon('arrow')}</button>`:''}
     <nav class="pj-tabs" aria-label="Представление проекта">
       ${Object.entries(views).map(([key,title])=>`<a href="${join(p.id,key)}" data-view-link="${key}" ${key===view?'aria-current="page"':''}>${icon(key)}${title}</a>`).join('')}
       <button type="button" class="view-picker" data-views aria-haspopup="dialog" aria-pressed="${extra}">${extra?views[view]:'Ещё'}</button>
     </nav>
     <div class="pj-body"></div></section>`;
   const pane=host.querySelector('.pj-detail'),body=pane.querySelector('.pj-body');
   if(view==='gantt')root.ProjectGantt.render(body,p,{today:ctx.today,risks:a.risks,choose:ctx.choose,openTask:id=>ctx.openTask(id),editItem:id=>openEdit(ctx,p,id)});
   else if(view==='stages'){
     body.innerHTML=`<div class="pane">${stages(p,a)}</div>`;
     for(const s of body.querySelectorAll('details'))s.ontoggle=()=>stageState.set(s.dataset.group,s.open);
   }else if(view==='card')body.innerHTML=card(ctx,p,a);
   else history(ctx,p,body);
   pane.addEventListener('click',ev=>{
     const b=ev.target.closest('button');if(!b)return;
     if(b.dataset.pjTask)return ctx.openTask(b.dataset.pjTask);
     if(b.dataset.schedule)return openEdit(ctx,p,b.dataset.schedule);
     if(b.hasAttribute('data-edit-project'))return openEdit(ctx,p);
     if(b.hasAttribute('data-views'))return ctx.choose({
       title:'Проект',selected:view,
       items:[{id:'card',label:'Карточка проекта'},{id:'hist',label:'История изменений'}],
       onSelect:id=>{location.hash=join(p.id,id)}
     });
     if(b.dataset.parent)return ctx.openEntry(b.dataset.parent);
     if(b.hasAttribute('data-alerts')){
       const late=b.dataset.alerts==='late';
       const box=ctx.modal(late?'Просроченные задачи':'Задачи под угрозой',`<div class="pj-log">${a.flagged.filter(i=>a.risks.get(i.task_id).late===late).map(i=>{
         const t=a.task.get(i.task_id),r=a.risks.get(i.task_id);
         return `<button type="button" data-flag="${str(i.task_id)}"><strong>${str(t?.title||'Связь с задачей')}</strong><small>${str(t?.assignee_display)} · ${str(t?.due_label||dt(t?.due_date))}</small><p>${str(r.reason)}</p></button>`;
       }).join('')}</div>`);
       box.onclick=e=>{const target=e.target.closest('button');if(target)ctx.openTask(target.dataset.flag)};
     }
   });
 }
 function render(ctx,id,mode){
   const all=ctx.workspace.projects||[];
   if(!id)return list(ctx,all);
   const p=all.find(p=>p.id===id);
   if(p)return detail(ctx,p,mode);
   ctx.el.innerHTML='<p class="hint">Проект недоступен. <a href="#projects">Все проекты</a></p>';
 }
 root.Projects={render,summary,linked,join,analyse};
 if(typeof module!=='undefined'&&module.exports)module.exports={analyse,stages,linked,summary,join,card};
})(globalThis);
