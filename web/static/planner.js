(() => {
'use strict';
const API='https://zoctuhhxmobxzzgqgmtn.supabase.co/functions/v1/coo-tasks/owner/planner';
const ACCESS='daya-coo-owner-link-v1', OLD='daya-coo-workspace-v1';
const $=s=>document.querySelector(s), shell=$('#shell'), dialog=$('#sheet'), toastBox=$('#toast');
const esc=s=>String(s??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow'}).format(new Date(d));
const date=d=>d?String(d).slice(0,10).split('-').reverse().join('.'):'';
const time=d=>new Date(d).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'});
const shortDate=d=>new Date(d+'T12:00Z').toLocaleDateString('ru-RU',{day:'numeric',month:'short',timeZone:'Europe/Moscow'}).replace(/\.$/,'');
const names={overview:'Обзор',tasks:'Задачи',calendar:'Календарь',plans:'Планы',projects:'Проекты',goals:'Обязательства',kpis:'Показатели',team:'Команда',history:'История',settings:'Данные и доступ'};
const paths={projects:'M3 3v18h18M6 6h6v2H6zM10 11h7v2h-7zM14 16h7v2h-7z',overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',tasks:'M9 5h12M9 12h12M9 19h12M2 5l1.5 1.5L6 3.5M2 12l1.5 1.5L6 10.5M2 19l1.5 1.5L6 17.5',calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 14h2m4 0h2m-8 3h2',plans:'M5 4h14v16H5zM8 8h8m-8 4h5m-5 4h8',goals:'M20 10a8 8 0 1 1-6-6M16 11a4.2 4.2 0 1 1-3-3M12 12l8-8m-3 3V3m0 4h4',kpis:'M3 20h18M5 16v-5m7 5V4m7 12V8',team:'M2 20v-2q0-4 6-4t6 4v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0m4-4a4 4 0 0 1 0 8m1 3q5 0 5 5',history:'M4 5v5h5m-5-1a9 9 0 1 1 0 7m8-9v5l4 2',settings:'M3 6h4m4 0h10M3 18h10m4 0h4M7 3v6m10 6v6',more:'M4 12h.2M12 12h.2M20 12h.2',refresh:'M20 4v6h-6M4 20v-6h6M20 10a8 8 0 0 0-15-2m-1 6a8 8 0 0 0 15 2',right:'m9 6 6 6-6 6',close:'M6 6l12 12M6 18 18 6',plus:'M5 12h14M12 5v14',link:'M9 15l6-6m-5-3 2-2a5 5 0 0 1 7 7l-2 2m-3 5-2 2a5 5 0 0 1-7-7l2-2'};
const icon=k=>`<svg class="pi" viewBox="0 0 24 24" aria-hidden="true"><path stroke-width="${k==='more'?3.6:1.75}" d="${paths[k]}"/></svg>`;
let token='',page='',toastTimer,initial=true,busy=false,seq=0,oldCopy=null,lastSync=0,stale=false;
function toast(message){clearTimeout(toastTimer);toastBox.textContent=message;toastBox.hidden=false;(dialog.open?dialog:document.body).append(toastBox);toastTimer=setTimeout(()=>toastBox.hidden=true,4200)}
function close(){if(dialog.open)dialog.close();document.body.append(toastBox);dialog.replaceChildren()}
function modal(title,markup){
 document.body.append(toastBox);
 dialog.innerHTML=`<header class="ph"><h2 id="modal-heading">${esc(title)}</h2><button class="ic" aria-label="Закрыть" data-dismiss>${icon('close')}</button></header><div class="pb">${markup}</div>`;
 dialog.querySelector('[data-dismiss]').onclick=close;
 if(!dialog.open)dialog.showModal();
 dialog.querySelector('[data-dismiss]').focus({preventScroll:true});
 return dialog.querySelector('.pb');
}
dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
const errors={cycle:'Задачи зависят друг от друга по кругу. Уберите одну связь.',invalid_dependency:'Проверьте связи между задачами.',duplicate_task:'Эта задача уже есть в проекте.',forbidden:'Доступ закрыт. Войдите по личной ссылке.',invalid_request:'Проверьте поля и даты.',conflict:'Запись уже изменилась. Откройте её заново.',not_found:'Запись недоступна.',locked_items:'Сначала снимите отметки с изменённых пунктов.',invalid_state:'Статус изменился. Обновите список.',period:'Проверьте период и связь с вышестоящим планом.',closed:'Утверждённые условия защищены от изменений.',feedback_required:'Укажите, что нужно доработать.',reason:'Укажите причину изменения.',incomplete:'Заполните план и обязательные показатели.',reminder_conflict:'Напоминание уже обрабатывается. Обновите встречу.'};
async function api(action,data={}){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
 try{
  const res=await fetch(API,{method:'POST',headers:{'X-COO-Owner-Token':token,'Content-Type':'application/json'},body:JSON.stringify({action,data}),signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
  const out=await res.json();
  if(!res.ok||!out.ok){const e=new Error(errors[out.error]||'Сервис временно недоступен. Повторите после обновления.');e.code=out.error||'server';throw e}
  return out;
 }catch(e){if(e.code&&typeof e.code==='string')throw e;throw Error('Соединение прервано. Проверьте состояние записи перед повтором.')}
 finally{clearTimeout(timer)}
}
const ctx={esc,date,toast,modal,close,api,editing,workspace:null,get today(){return iso(Date.now())},
 openEntry:id=>Roadmap.open(ctx,id),openTask:id=>Worklist.open(ctx,id),newTask:(plan,item)=>Worklist.create(ctx,plan,item),
 listTasks:(f='all',plan)=>{Worklist.filter(f,plan);go('tasks')},
 async mutate(action,data){
   const result=await api(action,data);
   await sync(false);
   return result;
 }};
function go(target){close();if(page===target)render();else location.hash=target}
function navEntry(k){return `<a href="#${k}" class="pn ${k===page?'chosen':''}" ${k===page?'aria-current="page"':''}>${icon(k)}<span>${names[k]}</span>${k==='tasks'&&ctx.workspace.counts.active?`<i>${ctx.workspace.counts.active}</i>`:''}</a>`}
const primary=['overview','tasks','calendar','plans'], secondary=['projects','goals','kpis','team','history','settings'];
function more(){const m=modal('Разделы',`<nav class="more-menu">${secondary.map(navEntry).join('')}</nav>`);m.onclick=e=>{if(e.target.closest('a'))close()}}
function render(){
 const w=ctx.workspace;if(!w)return;
 const deep=location.hash.match(/^#(plans|goals|kpis)\/([a-z0-9_-]{1,120})$/i);
 const route=location.hash.match(/^#projects(?:\/([a-z0-9_-]{1,120})(?:\/(gantt|stages|hist|card))?)?$/i);
 const key=route?'projects':deep?deep[1]:location.hash.slice(1);
 if(key==='review') {Worklist.filter('submitted');history.replaceState(null,'','#tasks')}
 const next=key==='review'?'tasks':Object.hasOwn(names,key)?key:'overview';
 if(page!==next){window.scrollTo(0,0);page=next}
 document.title=names[page]+' · Плановик COO';
 shell.innerHTML=`<aside class="rail"><a class="brand" href="#overview"><img src="./static/favicon.svg" width="32" height="32" alt="">Плановик <b>COO</b></a>
 <nav aria-label="Работа">${primary.map(navEntry).join('')}${navEntry('projects')}<div class="rail-label">Управление</div>${secondary.slice(1,-1).map(navEntry).join('')}</nav>
 <div class="rail-bottom">${navEntry('settings')}</div></aside>
 <div class="surface"><header class="top"><div class="top-title"><img src="./static/favicon.svg" alt="" width="26" height="26"><h1>${names[page]}</h1></div>
 <div class="top-actions"><div class="sync-time"><time>${date(ctx.today)}</time><a id="sync-state" href="#settings"></a></div><button class="ic" data-do="refresh" title="Обновить данные" aria-label="Обновить данные">${icon('refresh')}</button></div></header>
 <div id="network" role="status" hidden></div>
 ${oldCopy&&page==='overview'?'<button class="legacy" data-do="old">На этом устройстве есть прежняя копия. Проверить перенос →</button>':''}
 <main id="canvas"></main></div>
 <nav class="dock" aria-label="Основная навигация">${primary.map(navEntry).join('')}<button class="pn ${secondary.includes(page)?'chosen':''}" data-do="more">${icon('more')}<span>Ещё</span></button></nav>`;
 paintConnection();
 ctx.el=$('#canvas');
 ctx.refreshTasks=null;
 if(page==='overview')overview(w);
 if(page==='calendar')Agenda.render(ctx);
 if(page==='tasks')Worklist.render(ctx);
 if(page==='projects')Projects.render(ctx,route?.[1],route?.[2]);
 if(['plans','goals','kpis'].includes(page))Roadmap.render(ctx,page.slice(0,-1));
 if(page==='team')team(w);
 if(page==='settings')settings();
 if(page==='history')historyView(ctx.el);
 if(deep){
   history.replaceState(null,'',location.pathname+'#'+page);
   if(w.planning.some(r=>r.id===deep[2]&&r.kind===page.slice(0,-1)))ctx.openEntry(deep[2]);
   else toast('Запись недоступна');
 }
}
function overview(w){
 const c=w.counts, now=Date.now();
 const stats=[['active','Активные'],['today','На '+date(ctx.today).slice(0,5)],['overdue','Просрочено'],['submitted','Проверить']];
 const events=w.events.filter(e=>new Date(e.ends_at)>now).map(e=>({id:e.id,kind:'event',title:e.title,day:iso(e.starts_at),clock:time(e.starts_at),meta:time(e.starts_at)+'–'+time(e.ends_at)+' МСК'+(e.status==='tentative'?' · Предварительно':'')}));
 const deadlines=new Set(w.followups.filter(f=>f.kind==='deadline').map(f=>f.assignment_id));
 const followText=f=>f.kind==='deadline'?'Срок выполнения':deadlines.has(f.assignment_id)||f.assignee_display==='Я'?'Контроль':'Согласовать срок';
 const follows=w.followups.map(f=>({day:f.date,kind:f.kind,title:f.title,id:f.assignment_id,meta:f.assignee_display+' · '+followText(f)}));
 const timeline=[...events,...follows].sort((a,b)=>a.day.localeCompare(b.day)||(a.clock||'').localeCompare(b.clock||''));
 const rows=timeline.filter(x=>x.day>=ctx.today).slice(0,5);
 const late=timeline.filter(x=>x.day<ctx.today).slice(0,3);
 const reviews=w.review.map(t=>({day:iso(t.submitted_at||t.updated_at),title:t.title,id:t.id,meta:t.assignee_display+' · На проверке',kind:'review'}));
 const openRow=x=>`<div class="line"><button class="line-main" data-do="${x.kind==='event'?'event':'task'}" data-id="${x.id}">
 <span class="stamp ${x.kind} ${x.day<ctx.today&&x.kind!=='review'?'risk':''}">${shortDate(x.day)}<small>${esc(x.day.slice(0,4))}</small></span>
 <span class="copy"><strong>${esc(x.title)}</strong><small>${esc(x.meta)}</small></span>${icon('right')}</button>
 ${x.kind==='control'&&x.meta.indexOf('Я ·')!==0?`<button data-do="share" data-id="${x.id}" aria-label="Поделиться задачей" title="Поделиться задачей" class="ic share">${icon('link')}</button>`:''}</div>`;
 const plans=w.planning.filter(x=>x.kind==='plan'&&x.status!=='closed').sort((a,b)=>a.period_end.localeCompare(b.period_end));
 const kpis=w.planning.filter(x=>x.kind==='kpi'&&x.status!=='closed');
 const decisions=[...reviews,...late].slice(0,5);
 const titles={draft:'Черновик',approved:'Утверждён',closed:'Закрыт'};
 const block=(title,target,inside)=>`<section class="pane"><header><h2>${title}</h2><a href="#${target}">${names[target]}${icon('right')}</a></header>${inside}</section>`;
 ctx.el.innerHTML=`<div class="pulse">${stats.map(([filter,label])=>`<button data-do="filter" data-id="${filter}" class="${filter} ${c[filter]?'has':''}"><span>${label}</span><b>${c[filter]}</b></button>`).join('')}</div>
 <div class="quick"><button class="btn primary" data-do="new-task">${icon('plus')} Задача</button><button class="btn" data-do="new-event">${icon('calendar')} Встреча</button><button class="btn" data-do="new-plan">${icon('plans')} План</button></div>
 <div class="desk"><div>
 ${decisions.length?block('Требуют решения','tasks',decisions.map(openRow).join('')):''}
 ${(w.projects||[]).some(p=>!['done','archived'].includes(p.status))?block('Текущие проекты','projects',w.projects.filter(p=>!['done','archived'].includes(p.status)).slice(0,3).map(p=>Projects.summary(p,ctx.today)).join('')):''}
 ${block('Ближайшие даты','calendar',rows.map(openRow).join('')||'<p class="hint">Нет предстоящих встреч и сроков.</p>')}
 ${w.assignments.some(x=>!x.due_date&&!x.followup_date&&x.status!=='submitted')?block('Без срока','tasks',w.assignments.filter(x=>!x.due_date&&!x.followup_date&&x.status!=='submitted').slice(0,3).map(t=>`<button class="line-main" data-do="task" data-id="${t.id}"><span class="copy"><strong>${esc(t.title)}</strong><small>${esc(t.assignee_display)}</small></span>${icon('right')}</button>`).join('')):''}
 </div><div>
 ${block('Планы по периодам','plans',plans.slice(0,4).map(p=>`<button class="line-main" data-do="entry" data-id="${esc(p.id)}"><span class="copy"><strong>${esc(p.title)}</strong><small>${date(p.period_start)} – ${date(p.period_end)}${p.statistics?.total?' · '+p.statistics.done+' / '+p.statistics.total:''}</small></span><span class="tag">${titles[p.status]||'План'}</span></button>`).join('')||'<p class="hint">Укажите период и ожидаемый результат в разделе «Планы».</p>')}
 ${kpis.length?block('Стоимость сделки с КП','kpis',kpis.slice(0,4).map(k=>`<button class="line-main" data-do="entry" data-id="${esc(k.id)}"><span class="copy"><strong>${esc(k.title.replace(/ — сделки с КП$/,''))}</strong><small>${k.planned_quotes==null?'Определить план КП':esc(k.actual_quotes??'—')+' из '+esc(k.planned_quotes)+' КП'}${k.budget==null?' · Указать бюджет':''}</small></span><span class="kprice"><b>${k.cost_limit==null?'—':Number(k.cost_limit).toLocaleString('ru-RU')+' ₽'}</b><small>Ориентир</small></span></button>`).join('')):''}
 </div></div>`;
}
function team(w){
 ctx.el.innerHTML=`<section class="pane"><header><h2>Ответственные · ${w.people.length}</h2><button class="btn primary" data-do="person">${icon('plus')} Добавить</button></header>${w.people.map(p=>`<button class="line-main" data-do="person" data-id="${esc(p.name)}"><span class="avatar">${esc(p.name[0])}</span><span class="copy"><strong>${esc(p.name)}</strong><small>${esc(p.position)}</small></span>${icon('right')}</button>`).join('')}</section><p class="hint">Сотруднику можно отправить ссылку на отдельную задачу. Доступ к вашей панели остаётся у вас.</p>`;
}
function editPerson(name){
 const person=ctx.workspace.people.find(x=>x.name===name);
 const box=modal(person?'Ответственный':'Добавить сотрудника',`<form class="stack"><label class="field">Имя<input name="person" maxlength="120" required value="${esc(name)}" ${person?'readonly':''}></label><label class="field">Должность и зона ответственности<textarea name="role" maxlength="300">${esc(person?.position)}</textarea></label><p class="err"></p><button class="btn primary">Сохранить</button></form>`);
 box.querySelector('form').onsubmit=async e=>{
   e.preventDefault();const f=e.target.elements,n=f.person.value.trim();
   if(!person&&ctx.workspace.people.some(p=>p.name.toLowerCase()===n.toLowerCase())){box.querySelector('.err').textContent='Такое имя уже есть в списке.';return}
   try{await ctx.mutate('people.save',{name:n,position:f.role.value});close();toast('Сохранено')}catch(err){box.querySelector('.err').textContent=err.message}
 };
}
const journalNames={'project.save':'Сохранён проект','project.schedule':'Изменён график проекта','task.save':'Сохранена задача','task.status':'Изменён статус','task.progress':'Обновлён чек-лист','employee.progress':'Обновлён отчёт','employee.opened':'Открыта ссылка','employee.started':'Начата работа','employee.submitted':'Передано на проверку','entry.save':'Сохранено','entry.reject':'Отклонены изменения','entry.approve':'Утверждено','entry.close':'Период закрыт','event.save':'Сохранена встреча','event.delete':'Удалена встреча','people.save':'Сохранён сотрудник'};
async function historyView(el){
 el.innerHTML='<p class="hint">Загружаем историю…</p>';
 try{const {rows}=await api('history');
 el.innerHTML=`<section class="pane"><header><h2>Последние изменения</h2></header>${rows.map(r=>`<div class="line-main"><time>${date(iso(r.at))} · ${time(r.at)}</time><div class="copy"><strong>${esc(r.title)}</strong><small>${esc(journalNames[r.action]||r.action)}${r.status?' · '+esc(({in_progress:'В работе',submitted:'На проверке',done:'Выполнена',assigned:'Новая',archived:'В архиве'})[r.status]||''):''}${r.reason?' · '+esc(r.reason):''}</small></div></div>`).join('')||'<p class="hint">Изменения появятся после первого сохранения.</p>'}</section>`}
 catch(e){el.textContent=e.message}
}
function settings(){
 ctx.el.innerHTML=`<div class="pane"><header><h2>Рабочее пространство</h2><span class="tag">На сервере</span></header>
 <div class="stack pad"><p>Все устройства работают с одной базой в Supabase. На телефоне, планшете и компьютере откройте одну и ту же личную ссылку.</p>
 <p>Плановик сохраняет изменения на сервере. Открытый список обновляется при возврате на вкладку и раз в минуту. Пока вы заполняете форму, автообновление приостановлено.</p>
 <p>Браузер запоминает ключ входа. На общем компьютере нажмите «Выйти» после работы.</p>
 <div class="wrap"><button class="btn primary" data-do="backup">Скачать копию данных</button><button class="btn" data-do="logout">Выйти</button></div></div></div>
 <div class="pane"><header><h2>Перенос прежних данных</h2></header><div class="stack pad"><p>Добавьте записи из прежней версии планировщика. Перед переносом вы увидите состав копии. Существующие серверные записи сохранятся.</p>
 ${oldCopy?'<button class="btn" data-do="old">Проверить копию с устройства</button>':''}<label class="field">Перенести прежнюю локальную копию JSON<input type="file" id="importfile" accept=".json,application/json"></label></div></div>`;
 $('#importfile').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>11000000)throw Error();showImport(JSON.parse(await file.text()))}catch{toast('Проверьте размер и формат копии.')}}
}
function showImport(snapshot){
 const data=snapshot?.data;
 if(snapshot?.schema_version!==1||!Array.isArray(data?.users)||data.demo_mode===true)return toast('Выберите копию прежнего личного пространства.');
 const people=data.users.filter(u=>u.role==='employee');
 const counts=[['Обязательства','goals'],['Планы','plans'],['Задачи','tasks'],['Отчёты','reports'],['Показатели','kpis'],['История','audit']];
 const box=modal('Перенос в планировщик',`<div class="stack"><p>Прежнюю копию оставим на устройстве. Сервер пропустит уже перенесённую копию и совпадающие имена. Разные копии одного плана могут создать повторные записи.</p>
 <div>${counts.map(([title,k])=>`<div class="metric">${title}<b>${Number(data[k]?.length||0)}</b></div>`).join('')}</div>
 ${people.length?`<strong>Сотрудники</strong><div>${people.map(p=>`<p>${esc(p.name)} · ${esc(p.position)}</p>`).join('')}</div>`:''}
 <p class="err"></p><button class="btn primary">Перенести в базу</button></div>`);
 const button=box.querySelector('button');button.onclick=async()=>{button.disabled=true;try{const r=await api('import',snapshot);if(snapshot===oldCopy)oldCopy=null;close();await sync(false);toast(r.duplicate?'Копия уже перенесена':'Данные перенесены в планировщик')}catch(e){button.disabled=false;box.querySelector('.err').textContent=e.message}}
}
async function checkOld(){
 let raw;try{raw=localStorage.getItem(OLD)}catch{return}
 if(!raw)return;
 try{
 const snapshot=JSON.parse(raw),d=snapshot.data;
 if(!d||d.demo_mode||(!['goals','plans','tasks','reports','kpis','audit'].some(k=>d[k]?.length)&&!d.users.some(u=>u.role==='employee'&&!ctx.workspace.people.find(p=>p.name===u.name))))return;
 if(!(await api('import.check',snapshot)).exists)oldCopy=snapshot;
 }catch{toast('Прежнюю копию не удалось проверить. Она осталась на устройстве.')}
}
async function backup(){
 const out=await api('backup');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(out.backup)],{type:'application/json'}));a.download='COO-'+ctx.today+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function landing(message){
 shell.innerHTML=`<div class="start"><img width="48" height="48" src="./static/favicon.svg" alt=""><h1>Плановик COO</h1><p>${esc(message)}</p>${token?'<button class="btn primary" data-do="refresh">Обновить</button>':''}<form id="enter" class="stack"><label class="field">Личная ссылка<input type="password" autocomplete="off" required placeholder="Вставьте ссылку на плановик"></label><button class="btn">Открыть</button></form></div>`;
 $('#enter').onsubmit=e=>{e.preventDefault();const key=e.target.querySelector('input').value.trim().match(/#workspace=([a-f0-9]{64})$/);if(!key)return toast('Вставьте личную ссылку целиком.');token=key[1];sync(true)}
}
function paintConnection(){
 const link=$('#sync-state'),notice=$('#network');
 if(!link||!notice)return;
 const down=navigator.onLine===false;
 link.textContent=down?'Нет сети':stale?'Нет связи':'Общая база · '+time(lastSync);
 link.title='Последний ответ сервера '+date(iso(lastSync))+' в '+time(lastSync)+' МСК. Данные и доступ';
 link.classList.toggle('warn',stale||down);
 notice.hidden=!down&&!stale;
 notice.textContent=notice.hidden?'':'Нет связи с сервером. Показаны данные за '+date(iso(lastSync))+' на '+time(lastSync)+' МСК. Проверьте соединение и обновите данные.';
}
function editing(){
 return document.hidden||dialog.open||document.activeElement?.matches('input,textarea,select,[contenteditable=true]')||!!$('.ag-moving');
}
function pullChanges(force=false){
 if(!ctx.workspace||busy||editing()||navigator.onLine===false)return;
 if(!force&&!stale&&Date.now()-lastSync<1500)return;
 return sync(false,true);
}
async function sync(feedback,background=false){
 const mine=++seq;busy=true;
 const control=$('[data-do="refresh"]');if(control)control.disabled=true;
 try{
  const {workspace}=await api('home');if(mine!==seq||background&&editing())return;
  const unchanged=background&&iso(lastSync)===ctx.today&&JSON.stringify(ctx.workspace)===JSON.stringify(workspace);
  if(unchanged&&page==='tasks'&&ctx.refreshTasks)await ctx.refreshTasks();
  if(mine!==seq||background&&editing())return;
  ctx.workspace=workspace;lastSync=Date.now();stale=false;
  if(!background){try{localStorage.setItem(ACCESS,token)}catch{}}
  if(initial){initial=false;await checkOld()}
  if(mine!==seq)return;
  if(!unchanged)render();
  else paintConnection();
  if(feedback)toast('Данные обновлены');
 }catch(e){
  if(mine!==seq)return;
  if(e.code==='forbidden'){ctx.workspace=null;close();landing(e.message)}
  else if(!ctx.workspace||!$('#network'))landing('Не удалось загрузить планировщик. Проверьте соединение и обновите данные.');
  else {stale=true;paintConnection()}
 }finally{if(mine===seq)busy=false;if(control)control.disabled=false}
}
function handleLink(){
 const hash=location.hash;if(!hash.startsWith('#workspace='))return false;
 const match=hash.match(/^#workspace=([a-f0-9]{64})$/);history.replaceState(null,'',location.pathname+'#overview');
 if(!match){landing('Ссылка неполная. Откройте её целиком.');return true}
 token=match[1];sync(false);return true;
}
shell.addEventListener('click',async e=>{
 const button=e.target.closest('[data-do]');if(!button)return;
 const id=button.dataset.id;try{
 switch(button.dataset.do){
 case 'more':more();break;
 case 'refresh':await sync(true);break;
 case 'new-task':ctx.newTask();break;
 case 'task':ctx.openTask(id);break;
 case 'filter':ctx.listTasks(id);break;
 case 'share':Worklist.open(ctx,id,null,true);break;
 case 'event':Agenda.open(ctx,id);break;
 case 'new-event':Agenda.open(ctx,null,ctx.today);break;
 case 'entry':Roadmap.open(ctx,id);break;
 case 'new-plan':Roadmap.create(ctx,'plan');break;
 case 'person':editPerson(id);break;
 case 'old':showImport(oldCopy);break;
 case 'backup':button.disabled=true;await backup();break;
 case 'logout':++seq;try{localStorage.removeItem(ACCESS)}catch{}token='';ctx.workspace=null;oldCopy=null;initial=true;location.replace(location.pathname);break;
 }
 }catch(err){toast(err.message)}finally{button.disabled=false}
});
window.addEventListener('hashchange',()=>{close();if(location.hash.startsWith('#projects'))window.scrollTo(0,0);if(!handleLink())render()});
document.addEventListener('visibilitychange',()=>pullChanges());
window.addEventListener('focus',()=>pullChanges());
window.addEventListener('offline',()=>{stale=true;paintConnection()});
window.addEventListener('online',()=>pullChanges(true));
window.addEventListener('pageshow',e=>{if(e.persisted)pullChanges(true)});
dialog.addEventListener('close',()=>{if(stale||Date.now()-lastSync>15000)pullChanges()});
setInterval(()=>pullChanges(),60000);
if(!handleLink()){
 try{token=localStorage.getItem(ACCESS)||''}catch{}
 if(/^[a-f0-9]{64}$/.test(token))sync(false);else landing('Войдите по личной ссылке, чтобы увидеть свои планы и задачи.');
}
})();
