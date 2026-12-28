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
const names={overview:'Обзор',tasks:'Задачи',calendar:'Календарь',plans:'Планы',projects:'Проекты',goals:'Обязательства',kpis:'Показатели',team:'Команда',history:'История',notifications:'Уведомления',settings:'Данные и доступ'};
const paths={check:'M4 12l5 5L20 6',late:'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',notifications:'M5 10a7 7 0 0 1 14 0c0 3 1 5 2 7H3c1-2 2-4 2-7M10 20q2 3 4 0M12 2v1',projects:'M3 3v18h18M6 6h6v2H6zM10 11h7v2h-7zM14 16h7v2h-7z',overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',tasks:'M9 5h12M9 12h12M9 19h12M2 5l1.5 1.5L6 3.5M2 12l1.5 1.5L6 10.5M2 19l1.5 1.5L6 17.5',calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 14h2m4 0h2m-8 3h2',plans:'M5 4h14v16H5zM8 8h8m-8 4h5m-5 4h8',goals:'M20 10a8 8 0 1 1-6-6M16 11a4.2 4.2 0 1 1-3-3M12 12l8-8m-3 3V3m0 4h4',kpis:'M3 20h18M5 16v-5m7 5V4m7 12V8',team:'M2 20v-2q0-4 6-4t6 4v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0m4-4a4 4 0 0 1 0 8m1 3q5 0 5 5',history:'M4 5v5h5m-5-1a9 9 0 1 1 0 7m8-9v5l4 2',settings:'M3 6h4m4 0h10M3 18h10m4 0h4M7 3v6m10 6v6',more:'M4 12h.2M12 12h.2M20 12h.2',refresh:'M20 4v6h-6M4 20v-6h6M20 10a8 8 0 0 0-15-2m-1 6a8 8 0 0 0 15 2',right:'m9 6 6 6-6 6',close:'M6 6l12 12M6 18 18 6',plus:'M5 12h14M12 5v14',link:'M9 15l6-6m-5-3 2-2a5 5 0 0 1 7 7l-2 2m-3 5-2 2a5 5 0 0 1-7-7l2-2'};
const icon=k=>`<svg class="pi" viewBox="0 0 24 24" aria-hidden="true"><path stroke-width="${k==='more'?3.6:1.75}" d="${paths[k]}"/></svg>`;
let token='',page='',toastTimer,initial=true,busy=false,seq=0,oldCopy=null,lastSync=0,stale=false;
let requestsInFlight=0,taskSyncAt=0,taskFailure=null,taskRetry=null,taskDelay=5000;
// Ordinary reads do not block an explicitly requested application update.
window.PlannerPWA?.guard(()=>!dialog.open&&!requestsInFlight&&!window.PlannerNotifications?.busy()&&!$('#install-sheet')?.open&&!$('.ag-moving')&&!$('#enter input')?.value);
const installApp='<button type="button" class="btn" data-install-app><svg class="pi" viewBox="0 0 24 24" aria-hidden="true"><path stroke-width="1.8" d="M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></svg>Установить приложение</button>';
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
// Short lists share one accessible bottom sheet. A dismissed sheet never changes the view.
function choose({title,items,selected,onSelect}){
 const panel=modal(title,`<div class="view-list">${items.map(({id,label,count,danger},i)=>{
   const current=selected===id;
   const amount=Number.isInteger(count)?`<b>${count.toLocaleString('ru-RU')}</b>`:'';
   return `<button type="button" data-choice="${i}" aria-pressed="${current}" class="view-option${danger?' warn':''}"><span>${esc(label)}</span>${amount}${current?icon('check'):'<i></i>'}</button>`;
 }).join('')}</div>`);
 panel.onclick=e=>{
   const option=e.target.closest('[data-choice]');
   if(!option)return;
   const value=items[Number(option.dataset.choice)].id;
   close();
   onSelect(value);
 };
 const current=panel.querySelector('[aria-pressed=true]');
 current?.focus({preventScroll:true});
 current?.scrollIntoView({block:'nearest'});
 return panel;
}
dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
dialog.addEventListener('click',event=>{
 if(event.target!==dialog||!dialog.querySelector('.view-list'))return;
 const r=dialog.getBoundingClientRect();
 if(event.clientY<r.top||event.clientY>r.bottom||event.clientX<r.left||event.clientX>r.right)close();
});
const errors={cycle:'Задачи зависят друг от друга по кругу. Уберите одну связь.',invalid_dependency:'Проверьте связи между задачами.',duplicate_task:'Эта задача уже есть в проекте.',forbidden:'Доступ закрыт. Войдите по личной ссылке.',invalid_request:'Проверьте поля и даты.',conflict:'Запись уже изменилась. Откройте её заново.',not_found:'Запись недоступна.',locked_items:'Сначала снимите отметки с изменённых пунктов.',invalid_state:'Статус изменился. Обновите список.',period:'Проверьте период и связь с вышестоящим планом.',closed:'Утверждённые условия защищены от изменений.',feedback_required:'Укажите, что нужно доработать.',reason:'Укажите причину изменения.',incomplete:'Заполните план и обязательные показатели.',reminder_conflict:'Напоминание уже обрабатывается. Обновите встречу.'};
// Start the owner read while the rest of the interface is loading.
const modulesReady=document.readyState==='interactive'
 ? new Promise(resolve=>document.addEventListener('DOMContentLoaded',()=>resolve(),{once:true})):Promise.resolve();
const PENDING='coo-pending-access';
const validKey=value=>/^[a-f0-9]{64}$/.test(value);
let pendingAction=null,legacyChecked=false,bootMessage='',loadFailure=null;
let revision='',canRetry=false,lastAttempt=0,decodeGzip=typeof DecompressionStream==='function'&&typeof Response==='function'&&typeof atob==='function';
function forgetPending(){try{sessionStorage.removeItem(PENDING)}catch{}}
function readPending(){
 try{
  const x=JSON.parse(sessionStorage.getItem(PENDING)||'null');
  if(x&&x.until>Date.now()&&validKey(x.key))return x.key;
 }catch{}
 forgetPending();return '';
}
function enterKey(key,feedback){
 if(dialog.open)close();
 ctx.workspace=null;pendingAction=null;legacyChecked=false;revision='';oldCopy=null;initial=true;lastSync=0;resetTaskSync();token=key;
 // Keep only an unconfirmed key for this tab, so a failed first load survives reload.
 try{sessionStorage.setItem(PENDING,JSON.stringify({key,until:Date.now()+600000}))}catch{}
 return sync(feedback);
}
const failure=(code,message,temporary=false)=>Object.assign(new Error(message),{code,temporary});
const connectionError=()=>failure('network','Не удалось получить ответ от сервера.',true);
const malformed=()=>failure('invalid_response','Ответ сервера пришёл не полностью.',true);
async function api(action,data={},timeout=30000){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 const read=['home','task.list','task.get','task.link','history','project.history','backup','import.check'].includes(action);
 if(!read)requestsInFlight++;
 try{
  const res=await fetch(API,{method:'POST',headers:{'X-COO-Owner-Token':token,'Content-Type':'application/json'},body:JSON.stringify({action,data}),signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
  if(res.status===401||res.status===403)throw failure('forbidden',errors.forbidden);
  if(res.status===429)throw failure('rate_limit','Сервер просит подождать. Повторите через минуту.');
  if(res.status===408||res.status>=500)throw failure('server','Сервер временно недоступен. Код '+res.status+'.',true);
  let out;
  try{out=await res.json()}catch{if(controller.signal.aborted)throw connectionError();throw malformed()}
  if(typeof out?.ok!=='boolean')throw malformed();
  if(!res.ok||!out.ok){
   const code=out.error||'server';
   throw failure(code,Object.hasOwn(errors,code)?errors[code]:'Сервис временно недоступен. Повторите после обновления.',code==='temporarily_unavailable');
  }
  return out;
 }catch(e){
  if(e?.temporary!==undefined)throw e;
  if(!read)throw failure('network','Соединение прервано. Проверьте состояние записи перед повтором.');
  if(controller.signal.aborted)throw failure('timeout','Сервер не ответил вовремя.',true);
  throw connectionError();
 }finally{clearTimeout(timer);if(!read)requestsInFlight--}
}
async function readHome(mine,cold,part,base){
 for(let attempt=0;attempt<2;attempt++){
  if(seq!==mine)return;
  if(navigator.onLine===false)throw failure('offline','Нет сети. Загрузка продолжится при подключении.',true);
  const data={format:decodeGzip?'gzip-v1':'json-v1'};
  if(part){data.part=part;if(base)data.base=base}
  else if(ctx.workspace&&revision)data.revision=revision;
  try{
   const next=await api('home',data,attempt?10500:8000);
   if(seq!==mine)return;
   if(next.unchanged){
    if(ctx.workspace&&revision&&next.revision===revision)return {...next,workspace:ctx.workspace};
    throw malformed();
   }
   if(next.packed!==undefined){
    try{
     const bytes=Uint8Array.from(atob(next.packed),ch=>ch.charCodeAt(0));
     const stream=new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'));
     next.workspace=await new Response(stream).json();
    }catch{decodeGzip=false;throw malformed()}
   }
   const w=next.workspace;
   if(next.part&&(next.part!==part||!next.revision))throw malformed();
   if(!w?.counts||!Array.isArray(w.people))throw malformed();
   if(next.part!=='plans'&&!['assignments','review','followups','events'].every(k=>Array.isArray(w[k])))throw malformed();
   if(next.part!=='agenda'&&!Array.isArray(w.planning))throw malformed();
   return next;
  }catch(error){
   if(mine!==seq)return;
   if(attempt||!error.temporary||navigator.onLine===false)throw error;
   if(cold)loading('Соединение прервалось. Повторяем загрузку…');
   await new Promise(resolve=>setTimeout(resolve,400));
  }
 }
}
const ctx={esc,date,toast,modal,choose,close,api,editing,taskEditing,workspace:null,get today(){return iso(Date.now())},
 openEntry:id=>withPlans(()=>Roadmap.open(ctx,id)),openTask:id=>Worklist.open(ctx,id),newTask:(plan,item)=>withPlans(()=>Worklist.create(ctx,plan,item)),withPlans,taskListReceived,taskListFailed,
 listTasks:(f='all',plan)=>{Worklist.filter(f,plan);go('tasks')},
 async mutate(action,data){
   const result=await api(action,data);
   if(action.startsWith('task.')&&taskView()){
     // Return the confirmed write without waiting for the unrelated home read.
     void ctx.refreshTasks(true);
     void sync(false);
   }else await sync(false);
   return result;
 }};
function go(target){close();if(page===target)render();else location.hash=target}
function navEntry(k){return `<a href="#${k}" class="pn ${k===page?'chosen':''}" ${k===page?'aria-current="page"':''}>${icon(k)}<span>${names[k]}</span>${k==='tasks'&&ctx.workspace?.counts.active?`<i>${ctx.workspace.counts.active}</i>`:''}</a>`}
const common=['overview','tasks','calendar'], management=['goals','kpis','team','history'];
const dock=[...common,'projects'], secondary=['plans',...management,'notifications','settings'];
const rail=[...common,'plans','projects'];
function more(){const m=modal('Разделы',`<nav class="more-menu">${secondary.map(navEntry).join('')}</nav>`);m.onclick=e=>{if(e.target.closest('a'))close()}}
function render(){
 const w=ctx.workspace;if(!w&&!validKey(token))return;
 const deep=location.hash.match(/^#(plans|goals|kpis)\/([a-z0-9_-]{1,120})$/i);
 const route=location.hash.match(/^#projects(?:\/([a-z0-9_-]{1,120})(?:\/(gantt|stages|hist|card))?)?$/i);
 const notice=location.hash.match(/^#(tasks|calendar)\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i);
 const key=notice?notice[1]:route?'projects':deep?deep[1]:location.hash.slice(1);
 if(key==='review'&&typeof Worklist!=='undefined') {Worklist.filter('submitted');history.replaceState(null,'','#tasks')}
 const next=key==='review'?'tasks':Object.hasOwn(names,key)?key:'overview';
 if(page!==next){window.scrollTo(0,0);page=next}
 document.title=names[page]+' · Плановик COO';
 shell.innerHTML=`<aside class="rail"><a class="brand" href="#overview"><img src="./static/favicon.svg" width="32" height="32" alt="">Плановик <b>COO</b></a>
 <nav aria-label="Работа">${rail.map(navEntry).join('')}<div class="rail-label">Управление</div>${management.map(navEntry).join('')}</nav>
 <div class="rail-bottom">${navEntry('notifications')}${navEntry('settings')}</div></aside>
 <div class="surface"><header class="top" data-page="${page}"><div class="top-title"><img src="./static/favicon.svg" alt="" width="26" height="26"><h1>${names[page]}</h1>${page==='tasks'?taskRisk(w):''}</div>
 <div class="top-actions"><a class="sync-time" href="#settings"><time>${date(ctx.today)}</time><span id="sync-state"></span></a><button class="ic" data-do="refresh" title="Обновить данные" aria-label="Обновить данные">${icon('refresh')}</button>${page==='tasks'?`<button class="btn primary task-add" data-do="new-task" aria-label="Создать задачу">${icon('plus')}<span>Задача</span></button>`:''}</div></header>
 <div id="network" role="status" hidden></div>
 ${page==='overview'?`<button class="legacy" data-do="old" ${oldCopy?'':'hidden'}>На этом устройстве есть прежняя копия. Проверить перенос →</button>`:''}
 <main id="canvas"></main></div>
 <nav class="dock" aria-label="Основная навигация">${dock.map(navEntry).join('')}<button class="pn ${secondary.includes(page)?'chosen':''}" data-do="more">${icon('more')}<span>Ещё</span></button></nav>`;
 paintConnection();
 ctx.el=$('#canvas');
 ctx.refreshTasks=null;
 if(needsPart(page,w)){
  if(!w&&!busy&&loadFailure){retryPage(loadFailure);return;}
  ctx.el.innerHTML=waiting(w?'Загружаем раздел…':bootMessage);
  return;
 }
 if(page==='overview')overview(w);
 if(page==='calendar')Agenda.render(ctx);
 if(page==='tasks')Worklist.render(ctx);
 if(page==='projects')Projects.render(ctx,route?.[1],route?.[2]);
 if(['plans','goals','kpis'].includes(page))Roadmap.render(ctx,page.slice(0,-1));
 if(page==='team')team(w);
 if(page==='settings')settings();
 if(page==='notifications')window.PlannerNotifications.render(ctx,notifyRequest);
 if(notice){
   history.replaceState(null,'',location.pathname+'#'+page);
   if(page==='tasks')ctx.openTask(notice[2]);else Agenda.open(ctx,notice[2]);
 }
 if(page==='history')historyView(ctx.el);
 if(deep){
   history.replaceState(null,'',location.pathname+'#'+page);
   if(w.planning.some(r=>r.id===deep[2]&&r.kind===page.slice(0,-1)))ctx.openEntry(deep[2]);
   else toast('Запись недоступна');
 }
}
function overview(w){
 const c=w.counts, now=Date.now();
 const stats=[['active','Активные'],['today','Сегодня'],['overdue','Просрочено'],['submitted','Проверить']];
 const events=w.events.filter(e=>new Date(e.ends_at)>now).map(e=>({id:e.id,kind:'event',title:e.title,day:iso(e.starts_at),clock:time(e.starts_at),meta:time(e.starts_at)+'–'+time(e.ends_at)+' МСК'+(e.status==='tentative'?' · Предварительно':'')}));
 const deadlines=new Set(w.followups.filter(f=>f.kind==='deadline').map(f=>f.assignment_id));
 const followText=f=>f.kind==='deadline'?(f.due_precision&&f.due_precision!=='day'?'Период: '+f.due_label:'Срок выполнения'):deadlines.has(f.assignment_id)||f.assignee_display==='Я'?'Контроль':'Согласовать срок';
 const follows=w.followups.map(f=>({day:f.date,kind:f.kind,title:f.title,id:f.assignment_id,clock:f.kind==='control'?f.time||'09:00':'',meta:f.assignee_display+' · '+followText(f)+(f.kind==='control'?' · '+(f.time||'09:00')+' МСК':'')}));
 const timeline=[...events,...follows].sort((a,b)=>a.day.localeCompare(b.day)||(a.clock||'').localeCompare(b.clock||''));
 const rows=timeline.filter(x=>x.day>=ctx.today).slice(0,5);
 const late=timeline.filter(x=>x.day<ctx.today).slice(0,3);
 const reviews=w.review.map(t=>({day:iso(t.submitted_at||t.updated_at),title:t.title,id:t.id,meta:t.assignee_display+' · На проверке',kind:'review'}));
 const openRow=x=>`<div class="line"><button class="line-main" data-do="${x.kind==='event'?'event':'task'}" data-id="${x.id}">
 <span class="stamp ${x.kind} ${x.day<ctx.today&&x.kind!=='review'?'risk':''}">${shortDate(x.day)}<small>${esc(x.day.slice(0,4))}</small></span>
 <span class="copy"><strong>${esc(x.title)}</strong><small>${esc(x.meta)}</small></span>${icon('right')}</button>
 ${x.kind==='control'&&x.meta.indexOf('Я ·')!==0?`<button data-do="share" data-id="${x.id}" aria-label="Поделиться задачей" title="Поделиться задачей" class="ic share">${icon('link')}</button>`:''}</div>`;
 const plans=(w.planning||[]).filter(x=>x.kind==='plan'&&x.status!=='closed').sort((a,b)=>a.period_end.localeCompare(b.period_end));
 const kpis=(w.planning||[]).filter(x=>x.kind==='kpi'&&x.status!=='closed');
 const kpiPreview=k=>{
  const generic=window.GenericMetrics;
  if(generic?.isGeneric(k))return `<button class="line-main" data-do="entry" data-id="${esc(k.id)}"><span class="copy"><strong>${esc(k.title)}</strong><small>Факт: ${esc(generic.describeFact(k))}</small></span><span class="kprice"><b>${esc(generic.target(k))}</b><small>Ориентир</small></span></button>`;
  return `<button class="line-main" data-do="entry" data-id="${esc(k.id)}"><span class="copy"><strong>${esc(k.title.replace(/ — сделки с КП$/,''))}</strong><small>${k.planned_quotes==null?'Определить план КП':esc(k.actual_quotes??'—')+' из '+esc(k.planned_quotes)+' КП'}${k.budget==null?' · Указать бюджет':''}</small></span><span class="kprice"><b>${k.cost_limit==null?'—':Number(k.cost_limit).toLocaleString('ru-RU')+' ₽'}</b><small>Ориентир</small></span></button>`;
 };
 const decisions=[...reviews,...late].slice(0,5);
 const titles={draft:'Черновик',approved:'Утверждён',closed:'Закрыт'};
 const block=(title,target,inside)=>`<section class="pane"><header><h2>${title}</h2><a href="#${target}">${names[target]}${icon('right')}</a></header>${inside}</section>`;
 ctx.el.innerHTML=`<div class="pulse" role="group" aria-label="Задачи">${stats.map(([filter,label])=>`<button data-do="filter" data-id="${filter}" class="${filter} ${c[filter]?'has':''}"><span>${label}</span><b>${c[filter]}</b></button>`).join('')}</div>
 <div class="quick"><button class="btn primary" data-do="new-task">${icon('plus')} Задача</button><button class="btn" data-do="new-event">${icon('calendar')} Встреча</button><button class="btn" data-do="new-plan">${icon('plans')} План</button></div>
 <div class="desk"><div>
 ${decisions.length?block('Требуют решения','tasks',decisions.map(openRow).join('')):''}
 ${block('Ближайшие даты','calendar',rows.map(openRow).join('')||'<p class="hint">Нет предстоящих встреч и сроков.</p>')}
 ${(w.projects||[]).some(p=>!['done','archived'].includes(p.status))?block('Текущие проекты','projects',w.projects.filter(p=>!['done','archived'].includes(p.status)).slice(0,3).map(p=>Projects.summary(p,ctx.today)).join('')):''}
 ${w.assignments.some(x=>!x.due_date&&!x.followup_date&&x.status!=='submitted')?block('Без срока','tasks',w.assignments.filter(x=>!x.due_date&&!x.followup_date&&x.status!=='submitted').slice(0,3).map(t=>`<button class="line-main" data-do="task" data-id="${t.id}"><span class="copy"><strong>${esc(t.title)}</strong><small>${esc(t.assignee_display)}</small></span>${icon('right')}</button>`).join('')):''}
 </div><div>
 ${!w.planning?waiting('Загружаем планы и проекты…'):block('Планы по периодам','plans',plans.slice(0,4).map(p=>`<button class="line-main" data-do="entry" data-id="${esc(p.id)}"><span class="copy"><strong>${esc(p.title)}</strong><small>${date(p.period_start)} – ${date(p.period_end)}${p.statistics?.total?' · '+p.statistics.done+' / '+p.statistics.total:''}</small></span><span class="tag">${titles[p.status]||'План'}</span></button>`).join('')||'<p class="hint">Укажите период и ожидаемый результат в разделе «Планы».</p>')}
 ${kpis.length?block('Показатели','kpis',kpis.slice(0,4).map(kpiPreview).join('')):''}
 </div></div>`;
}
function team(w){
 ctx.el.innerHTML=`<section class="pane team-list"><header><h2>Ответственные · ${w.people.length}</h2><button class="btn primary" data-do="person">${icon('plus')} Добавить</button></header>${w.people.map(p=>`<button class="line-main" data-do="person" data-id="${esc(p.name)}"><span class="avatar">${esc(p.name[0])}</span><span class="copy"><strong>${esc(p.name)}</strong><small>${esc(p.position)}</small></span>${icon('right')}</button>`).join('')}</section><p class="hint">Сотруднику можно отправить ссылку на отдельную задачу. Доступ к вашей панели остаётся у вас.</p>`;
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
 const statuses={in_progress:'В работе',submitted:'На проверке',done:'Выполнена',assigned:'Новая',opened:'Открыта',archived:'В архиве'};
 const byDate=new Map();
 for(const r of rows){
   const day=iso(r.at);
   if(!byDate.has(day))byDate.set(day,[]);
   byDate.get(day).push(r);
 }
 const item=r=>{
   const label=[journalNames[r.action]||r.action,statuses[r.status]].filter(Boolean).join(' · ');
   const line=`<time>${time(r.at)}</time><span class="copy"><strong>${esc(r.title)}</strong><small>${esc(label)}</small></span>`;
   return `<details class="history-row"><summary>${line}${icon('right')}</summary>${r.reason?'<p>'+esc(r.reason)+'</p>':''}</details>`;
 };
 el.innerHTML=[...byDate].map(([day,changes])=>`<section class="pane history-day"><header><h2>${date(day)}</h2><span class="tag">${changes.length}</span></header>${changes.map(item).join('')}</section>`).join('')||'<p class="hint">Изменения появятся после первого сохранения.</p>'}
 catch(e){el.textContent=e.message}
}
async function notifyRequest(action,data={}){
 if(!validKey(token)||!ctx.workspace)throw connectionError();
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),11500);
 try{
  const result=await fetch(API.replace('/coo-tasks/owner/planner','/coo-push/owner'),{
    method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
    signal:controller.signal,headers:{'Content-Type':'application/json','X-COO-Owner-Token':token},
    body:JSON.stringify({action,data})
  });
  if(!result.ok)throw connectionError();
  return await result.json();
 }finally{clearTimeout(timer)}
}
// A notification tap must not navigate away from a form in progress.
let deferredNotice='';
function visitNotice(route){
 if(!/^#(?:overview|tasks|calendar|projects)(?:\/[0-9a-f-]{36})?$/.test(route))return;
 if(dialog.open||$('#install-sheet')?.open||window.PlannerNotifications?.busy()||$('.ag-moving')||requestsInFlight){
  deferredNotice=route;
  toast('Завершите ввод, затем откройте уведомление.');
  return;
 }
 if(location.hash===route)draw();else location.hash=route;
}
navigator.serviceWorker?.addEventListener?.('message',e=>{
 if(e.data?.type==='COO_NOTICE'&&typeof e.data.route==='string')visitNotice(e.data.route);
});
function resumeNotice(){
 if(!deferredNotice||dialog.open||$('#install-sheet')?.open||window.PlannerNotifications?.busy()||requestsInFlight||$('.ag-moving'))return;
 const route=deferredNotice;deferredNotice='';visitNotice(route);
}
dialog.addEventListener('close',()=>setTimeout(resumeNotice,0));
$('#install-sheet')?.addEventListener?.('close',resumeNotice);
function settings(){
 ctx.el.innerHTML=`<section class="pane account"><header><h2>Рабочее пространство</h2><span class="tag">На сервере</span></header>
 <div class="pad"><p>Все устройства работают с одной базой. Для входа используйте личную ссылку.</p>
 <div class="account-actions"><a class="btn" href="#notifications">${icon('notifications')}Уведомления</a>${installApp}<button class="btn" data-do="backup">Скачать копию данных</button></div>
 <details><summary>Как хранятся данные</summary><p>Плановик сохраняет изменения в Supabase. Список задач загружается отдельно от остальных данных и обновляется при возврате в приложение и раз в минуту. При сбое сохраняется последний полученный экран. Фоновое обновление не заменяет введённые данные формы.</p></details>
 <details ${oldCopy?'open':''}><summary>Перенос прежних данных</summary><div class="stack"><p>Перед переносом вы увидите состав копии. Существующие записи сохранятся.</p>
 ${oldCopy?'<button class="btn" data-do="old">Проверить копию с устройства</button>':''}<label class="field">Локальная копия JSON<input type="file" id="importfile" accept=".json,application/json"></label></div></details>
 <div class="account-exit"><p>Устройство запоминает ключ входа. На общем устройстве выйдите после работы.</p><button class="btn" data-do="logout">Выйти</button></div></div></section>`;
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
async function checkOld(key){
 let raw;try{raw=localStorage.getItem(OLD)}catch{return}
 if(!raw)return;
 try{
 const snapshot=JSON.parse(raw),d=snapshot.data;
 if(!d||d.demo_mode||(!['goals','plans','tasks','reports','kpis','audit'].some(k=>d[k]?.length)&&!d.users.some(u=>u.role==='employee'&&!ctx.workspace.people.find(p=>p.name===u.name))))return;
 if(!(await api('import.check',snapshot)).exists&&key===token&&ctx.workspace){oldCopy=snapshot;const link=$('.legacy');if(link)link.hidden=false}
 }catch{toast('Прежнюю копию не удалось проверить. Она осталась на устройстве.')}
}
async function backup(){
 const out=await api('backup');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(out.backup)],{type:'application/json'}));a.download='COO-'+ctx.today+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function startScreen(message,controls=''){
 shell.innerHTML=`<div class="start"><img width="46" height="46" src="./static/favicon.svg" alt=""><h1>Плановик COO</h1><p role="status">${esc(message)}</p>${controls}</div>`;
}
function waiting(text){
 return `<section class="pane boot-pane" role="status"><div class="boot-wait" aria-hidden="true"></div>
 <span class="boot-status">${esc(stale?'Не все данные получены. Нажмите «Обновить».':text)}</span>
 <div aria-hidden="true" class="boot-rows"><i></i><i></i><i></i></div></section>`;
}
function loading(message='Загружаем данные…'){
 bootMessage=message;if(!taskView())draw();
}
function landing(message){
 startScreen(message,'<form id="enter" class="stack"><label class="field">Личная ссылка<input type="password" autocomplete="off" required placeholder="Вставьте ссылку на плановик"></label><button class="btn primary">Открыть</button></form>'+installApp);
 $('#enter').onsubmit=e=>{
  e.preventDefault();const key=e.target.querySelector('input').value.trim().match(/#workspace=([a-f0-9]{64})$/);
  if(!key)return toast('Вставьте личную ссылку целиком.');
  enterKey(key[1],true);
 };
}
function retryPage(err){
 loadFailure=err;
 const message=navigator.onLine===false?'Нет сети. Загрузка продолжится при подключении.':err.message;
 const controls=`<div class="stack boot-actions">
 <button class="btn primary" data-do="refresh">Повторить загрузку</button>
 <button class="btn" data-do="probe">Проверить связь</button>
 <small id="probe-result" role="status">Повторно вводить личную ссылку не нужно.</small></div>`;
 const area=$('#canvas');
 if(!area)return startScreen(message,controls);
 area.innerHTML=`<section class="pane boot-error"><h2>Нет данных с сервера</h2><p role="status">${esc(message)}</p>${controls}</section>`;
 paintConnection();
}
async function probe(){
 const result=$('#probe-result');if(!result)return;
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),5500);
 result.textContent='Проверяем доступность сервера…';
 try{
  const res=await fetch(API.replace('/owner/planner','/health'),{method:'GET',credentials:'omit',cache:'no-store',signal:ctrl.signal,redirect:'error',referrerPolicy:'no-referrer'});
  if(!res.ok||!(await res.json()).ok)throw Error();
  result.textContent='Сервер доступен. Повторяем загрузку…';
  if(result.isConnected&&!busy&&token)await sync(true);
 }catch{
  result.textContent=navigator.onLine===false?'Устройство не в сети.':'Браузер не получил ответ от сервера. Попробуйте другую сеть, например мобильный интернет.';
 }finally{clearTimeout(timer)}
}
function draw(){
 try{render()}catch{
  startScreen('Данные получены, но раздел не открылся. Обновите приложение.',
   '<button class="btn primary" data-do="reload">Обновить приложение</button><a href="#overview">К обзору</a>');
 }
}
function taskView(){return page==='tasks'&&typeof ctx.refreshTasks==='function'}
function taskRisk(w){const n=Number(w?.counts?.overdue||0);return `<button class="task-risk" data-do="filter" data-id="overdue" title="Все просроченные задачи" aria-label="Все просроченные задачи · ${n}" ${n?'':'hidden'}><span>${icon('late')}${n}</span></button>`}
function updateTaskChrome(){
 const counts=ctx.workspace?.counts;if(!counts)return;
 const risk=$('.task-risk');if(risk){risk.hidden=!counts.overdue;risk.innerHTML=`<span>${icon('late')}${Number(counts.overdue)}</span>`;risk.setAttribute('aria-label','Все просроченные задачи · '+Number(counts.overdue))}
 for(const link of shell.querySelectorAll('a[href="#tasks"]')){
  const count=link.querySelector('i');if(count){if(counts.active)count.textContent=counts.active;else count.remove()}
  else if(counts.active){const c=document.createElement('i');c.textContent=counts.active;link.append(c)}
 }
}
function resetTaskSync(){
 clearTimeout(taskRetry);taskRetry=null;taskSyncAt=0;taskFailure=null;taskDelay=5000;
 if(typeof Worklist!=='undefined')Worklist.clearCache?.();
}
function denyAccess(){
 ++seq;busy=false;resetTaskSync();pendingAction=null;
 try{if(localStorage.getItem(ACCESS)===token)localStorage.removeItem(ACCESS)}catch{}
 forgetPending();token='';ctx.workspace=null;revision='';canRetry=false;ctx.refreshTasks=null;
 if(dialog.open)close();
 landing(errors.forbidden);
}
function taskListReceived(){
 taskSyncAt=Date.now();taskFailure=null;taskDelay=5000;clearTimeout(taskRetry);taskRetry=null;
 beginSession();paintConnection();
}
function taskListFailed(error){
 if(error?.code==='forbidden')return denyAccess();
 taskFailure=error;paintConnection();
 if(!taskRetry&&error?.temporary!==false){
  taskRetry=setTimeout(()=>{taskRetry=null;taskDelay=Math.min(taskDelay*2,60000);
   if(taskView()&&!document.hidden&&navigator.onLine!==false&&!requestsInFlight)void ctx.refreshTasks();
  },taskDelay);
 }
}
function paintConnection(){
 const link=$('#sync-state'),notice=$('#network');
 if(!link||!notice)return;
 if(page==='tasks'&&(taskSyncAt||taskFailure)){
  const down=navigator.onLine===false,failed=down||!!taskFailure;
  link.textContent=down?'Нет сети':taskFailure?'Нет связи':'Задачи · '+time(taskSyncAt);
  link.title=taskSyncAt?'Последний ответ списка задач в '+time(taskSyncAt)+' МСК':'Список задач ещё не получен';
  link.classList.toggle('warn',failed);
  notice.hidden=!(failed&&taskSyncAt||!failed&&(stale||loadFailure));
  notice.textContent=notice.hidden?'':failed?'Последний успешный ответ: '+time(taskSyncAt)+' МСК. ':'Задачи доступны. Остальные данные не обновились. ';
  if(!notice.hidden){const button=document.createElement('button');button.className='boot-retry';button.dataset.do='refresh';button.textContent='Обновить';notice.appendChild(button)}
  return;
 }
 if(!ctx.workspace){
  link.textContent=loadFailure?'Нет связи':'Подключение…';link.title=loadFailure?'Нет ответа от сервера':'Подключаемся к общей базе';
  notice.hidden=true;return;
 }
 const down=navigator.onLine===false;
 link.textContent=down?'Нет сети':stale?'Нет связи':'Общая база · '+time(lastSync);
 link.title='Последний ответ сервера '+date(iso(lastSync))+' в '+time(lastSync)+' МСК. Данные и доступ';
 link.classList.toggle('warn',stale||down);
 notice.hidden=!down&&!stale;
 notice.textContent=notice.hidden?'':(down?'Нет сети. ':'Обновить все данные не удалось. ')+'Последний ответ '+date(iso(lastSync))+' в '+time(lastSync)+' МСК.';
 if(!notice.hidden&&notice.appendChild){
  const button=document.createElement('button');button.className='boot-retry';button.dataset.do='refresh';button.textContent='Обновить';notice.appendChild(button);
 }
}
function editing(){
 return document.hidden||dialog.open||window.PlannerNotifications?.busy()||$('#install-sheet')?.open||document.activeElement?.matches('input,textarea,select,[contenteditable=true]')||!!$('.ag-moving');
}
function taskEditing(){
 return document.hidden||dialog.open||window.PlannerNotifications?.busy()||$('#install-sheet')?.open||document.activeElement?.matches('[data-jump]')||!!$('.ag-moving');
}
function pullChanges(force=false){
 if(document.hidden||navigator.onLine===false||!validKey(token)||requestsInFlight)return;
 if(taskView()&&(force||taskFailure||Date.now()-taskSyncAt>1500))void ctx.refreshTasks();
 if(busy||editing())return;
 if(!ctx.workspace){
  if(canRetry&&(force||Date.now()-lastAttempt>1500))return sync(false);
  return;
 }
 if(!force&&!stale&&Date.now()-lastSync<1500)return;
 return sync(false,true);
}
// Choose the smallest useful first screen. Never merge parts of different revisions.
function firstPart(){
 return /^#(tasks|review)(\/|$)/.test(location.hash)?null:/^#(projects|plans|goals|kpis)(\/|$)/.test(location.hash)?'plans':'agenda';
}
function needsPart(page,w){
 if(page==='tasks'&&typeof Worklist!=='undefined')return false;
 if(!w)return true;
 if(['team','history','settings','notifications'].includes(page))return false;
 return ['overview','calendar'].includes(page)?!w.events:!w.planning;
}
function withPlans(fn){
 if(ctx.workspace?.planning)return fn();
 if(!validKey(token))return;
 pendingAction=fn;
 if(!busy)sync(false);
 toast('Загружаем данные для карточки…');
}
function beginSession(){
 if(!initial)return;
 initial=false;
 try{localStorage.setItem(ACCESS,token)}catch{}
 forgetPending();
}
async function sync(feedback,background=false){
 const mine=++seq,cold=!ctx.workspace;busy=true;canRetry=false;
 const control=taskView()?null:$('[data-do="refresh"]');if(control)control.disabled=true;
 if(cold){loadFailure=null;if(!taskView())loading()}
 // Worklist is deferred; start it when its module is ready, not when home finishes.
 void modulesReady.then(()=>{if(mine===seq&&page==='tasks'&&!taskView())draw()});
 try{
  let result=await readHome(mine,cold,cold?firstPart():null);
  if(!result||mine!==seq||background&&editing()&&!taskView())return;
  await modulesReady;
  if(mine!==seq||background&&editing()&&!taskView())return;
  let preserve=false;
  if(result.part){
   ctx.workspace=result.workspace;revision='';lastSync=Date.now();stale=false;
   beginSession();if(!taskView())draw();else {updateTaskChrome();paintConnection()}
   const other=result.part==='plans'?'agenda':'plans';
   const rest=await readHome(mine,false,other,result.revision);
   if(!rest||mine!==seq)return;
   if(rest.part){
    if(rest.revision!==result.revision||rest.part!==other)throw malformed();
    preserve=page!=='overview'&&!needsPart(page,ctx.workspace);
    result={workspace:{...result.workspace,...rest.workspace},revision:rest.revision};
   }else{
    // Data changed between requests. The server supplied a fresh complete response.
    result=rest;
   }
  }
  const {workspace}=result;
  const unchanged=background&&iso(lastSync)===ctx.today&&
   (result.unchanged===true||JSON.stringify(ctx.workspace)===JSON.stringify(workspace));
  if(mine!==seq||background&&editing()&&!taskView())return;
  ctx.workspace=workspace;revision=result.revision||'';lastSync=Date.now();stale=false;loadFailure=null;
  beginSession();
  if(taskView()){updateTaskChrome();paintConnection()}
  else if(!unchanged&&!preserve)draw();else paintConnection();
  if(!legacyChecked){legacyChecked=true;void checkOld(token)}
  const fn=pendingAction;pendingAction=null;
  if(fn)fn();
  if(feedback&&!cold)toast('Данные обновлены');
 }catch(e){
  if(mine!==seq)return;
  const wanted=pendingAction;pendingAction=null;
  if(e.code==='forbidden'){
   denyAccess();
  }else if(taskView()){
   loadFailure=e;stale=true;lastAttempt=Date.now();canRetry=!!e.temporary||e.code==='rate_limit';
   paintConnection();if(wanted)toast('Не удалось загрузить параметры. Повторите.');
  }else if(!ctx.workspace){
   lastAttempt=Date.now();canRetry=!!e.temporary||e.code==='rate_limit';
   retryPage(e.code?e:connectionError());
  }else{
   stale=true;paintConnection();
   if(ctx.el?.querySelector?.('.boot-status'))ctx.el.querySelector('.boot-status').textContent='Часть данных недоступна. Повторите загрузку.';
   if(feedback)toast(e.message);
  }
 }finally{if(mine===seq)busy=false;if(control)control.disabled=false}
}
function handleLink(){
 const hash=location.hash;if(!hash.startsWith('#workspace='))return false;
 const match=hash.match(/^#workspace=([a-f0-9]{64})$/);
 history.replaceState(null,'',location.pathname+(location.search||'')+'#overview');
 if(!match){if(ctx.workspace){toast('Ссылка неполная.');draw()}else landing('Ссылка неполная. Откройте её целиком.');return true}
 enterKey(match[1],false);return true;
}
shell.addEventListener('click',async e=>{
 const button=e.target.closest('[data-do]');if(!button)return;
 const id=button.dataset.id;try{
 switch(button.dataset.do){
 case 'more':more();break;
 case 'refresh':if(taskView()){
   void ctx.refreshTasks(true);
   if(!busy)void sync(false);
 }else if(!busy)await sync(true);break;
 case 'probe':button.disabled=true;await probe();break;
 case 'reload':location.reload();break;
 case 'new-task':if(page==='tasks')withPlans(()=>Worklist.newForList(ctx));else ctx.newTask();break;
 case 'task':ctx.openTask(id);break;
 case 'filter':ctx.listTasks(id);break;
 case 'share':Worklist.open(ctx,id,null,true);break;
 case 'event':Agenda.open(ctx,id);break;
 case 'new-event':Agenda.open(ctx,null,ctx.today);break;
 case 'entry':Roadmap.open(ctx,id);break;
 case 'new-plan':withPlans(()=>Roadmap.create(ctx,'plan'));break;
 case 'person':editPerson(id);break;
 case 'old':showImport(oldCopy);break;
 case 'backup':button.disabled=true;await backup();break;
 case 'logout':button.disabled=true;await window.PlannerNotifications?.disable(notifyRequest);++seq;resetTaskSync();forgetPending();revision='';canRetry=false;try{localStorage.removeItem(ACCESS)}catch{}token='';ctx.workspace=null;oldCopy=null;initial=true;location.replace(location.pathname);break;
 }
 }catch(err){toast(err.message)}finally{button.disabled=false}
});
window.addEventListener('hashchange',()=>{pendingAction=null;close();if(location.hash.startsWith('#projects'))window.scrollTo(0,0);if(!handleLink())draw()});
document.addEventListener('visibilitychange',()=>pullChanges());
window.addEventListener('focus',()=>pullChanges());
window.addEventListener('offline',()=>{stale=true;paintConnection()});
window.addEventListener('online',()=>pullChanges(true));
window.addEventListener('pageshow',e=>{if(e.persisted)pullChanges(true)});
dialog.addEventListener('close',()=>{if(stale||Date.now()-lastSync>15000)pullChanges()});
setInterval(()=>{resumeNotice();return pullChanges(true)},60000);
if(!handleLink()){
 token=readPending();
 if(!token)try{token=localStorage.getItem(ACCESS)||''}catch{}
 if(validKey(token))sync(false);else landing('Войдите по личной ссылке, чтобы увидеть свои планы и задачи.');
}
})();
