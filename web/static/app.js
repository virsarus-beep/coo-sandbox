const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const PATHS = {
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 target:'M21 12a9 9 0 1 1-9-9 M17 12a5 5 0 1 1-5-5 M12 12l9-9 M16 3h5v5',
 plan:'M8 3H5a2 2 0 0 0-2 2v15a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V5a2 2 0 0 0-2-2h-3 M8 2h8v4H8z M7 11h10 M7 15h7',
 check:'M5 12l4 4L19 6',tasks:'M9 5h12 M9 12h12 M9 19h12 M3 5h.01 M3 12h.01 M3 19h.01',
 review:'M9 11l2 2 4-4 M9 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-8 M9 2h6v4H9z M17 3l2 2 3-3',
 chart:'M4 3v18h18 M8 16v-5 M13 16V7 M18 16V3',
 team:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
 history:'M3 12a9 9 0 1 0 3-6.7L3 8 M3 3v5h5 M12 7v5l3 2',
 logout:'M9 3H4v18h5 M9 12h12 M17 8l4 4-4 4',
 calendar:'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4',
 plus:'M12 5v14 M5 12h14',arrow:'M5 12h14 M14 7l5 5-5 5',chevron:'M9 5l7 7-7 7',
 close:'M6 6l12 12 M18 6 6 18',alert:'M12 3 2 21h20L12 3z M12 9v5 M12 18h.01',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2',
 info:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 11v6 M12 7h.01',
 link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
 copy:'M9 9h12v12H9z M5 15H3V3h12v2',edit:'M15 5l4 4 M4 20l5-1L21 7a2.8 2.8 0 0 0-4-4L5 15l-1 5z',
 trash:'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',menu:'M4 6h16 M4 12h16 M4 18h16',
 refresh:'M20 7a8 8 0 0 0-14-2L3 8 M3 3v5h5 M4 17a8 8 0 0 0 14 2l3-3 M16 16h5v5',shield:'M12 3 3 7v5c0 5 9 10 9 10s9-5 9-10V7l-9-4z M8 12l3 3 5-6',
 flag:'M5 21V3 M5 3c5-3 8 3 14 0v11c-6 3-9-3-14 0',send:'m22 2-7 20-4-9-9-4 20-7z M22 2 11 13',
 pause:'M8 5v14 M16 5v14',doc:'M14 2H4v20h16V8l-6-6z M14 2v6h6 M8 13h8 M8 17h5'
};
const icon = (name, cls='') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name] || PATHS.doc}"/></svg>`;
const DIRECTIONS = {marketing:'Маркетинг',support:'Сопровождение',automation:'Автоматизация',cabins:'Бытовки',operations:'Операционное управление',formwork:'Аренда опалубки'};
const STATUS = {draft:'Черновик',approved:'Утверждён',closed:'Закрыт',planned:'Запланирована',in_progress:'В работе',submitted:'На проверке',accepted:'Принята',returned:'Возвращена'};
const NAV = [ ['overview','Обзор','grid'],['calendar','Календарь','calendar'],['goals','Обязательства COO','target'],['plans','Планы','plan'],['tasks','Задачи','tasks'],['review','Приёмка результатов','review'],['kpis','Показатели и мотивация','chart'],['team','Команда','team'],['history','История решений','history'] ];
const state = {user:null,csrf:'',data:null,view:'overview',filters:{taskStatus:'all',taskPeriod:'all',assignee:'all',direction:'all',planStatus:'all'},modalContext:{},busy:false};
const localMode = () => window.COO_LOCAL_MODE === true;
const demoMode = () => window.COO_DEMO_MODE === true;
const browserMode = () => localMode() || demoMode();
const browserApi = () => localMode() ? window.COO_LOCAL_API : window.COO_DEMO_API;
const navLabel = (id,label) => browserMode()&&id==='team'?'Ответственные':label;
const manager = () => state.user?.role === 'manager';
const byId = (kind,id) => (state.data?.[kind] || []).find(x => String(x.id) === String(id));
const userName = id => byId('users',id)?.name || (String(id) === String(state.user?.id) ? state.user.name : 'Сотрудник');
const initials = name => String(name || '').split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();
const number = v => v == null ? '—' : new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(Number(v));
const money = v => v == null ? '—' : `${new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(Number(v))} ₽`;
const percent = v => v == null ? '—' : `${number(v)}%`;
const date = v => {if(!v)return 'Не задан';const d=new Date(`${String(v).slice(0,10)}T12:00:00Z`);return isNaN(d)?'—':new Intl.DateTimeFormat('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Europe/Moscow'}).format(d);};
const dateTime = v => {if(!v)return '—';const d=new Date(/[Z+]|\d-\d\d:\d\d$/.test(v)?v:`${v}Z`);return isNaN(d)?'—':new Intl.DateTimeFormat('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'}).format(d);};
const periodName = v => {if(!v)return 'Период не задан';return new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric',timeZone:'Europe/Moscow'}).format(new Date(`${v}-15T12:00:00Z`));};
const today = () => state.data?.today || new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Moscow'}).format(new Date());
const monthEnd = d => {const t=new Date(`${d.slice(0,7)}-01T12:00:00Z`);t.setUTCMonth(t.getUTCMonth()+1,0);return t.toISOString().slice(0,10);};
const planTasks = id => (state.data?.tasks || []).filter(t=>String(t.plan_id)===String(id));
const planIsActive = t => ['approved','closed'].includes(byId('plans',t.plan_id)?.status);
const overdue = t => t.due_date < today() && !['accepted','submitted'].includes(t.status) && byId('plans',t.plan_id)?.status === 'approved';
const latestReport = t => {if(t.latest_report&&typeof t.latest_report==='object')return t.latest_report;return (state.data?.reports||[]).filter(r=>r.task_id===t.id).sort((a,b)=>Number(b.id)-Number(a.id))[0];};
const safeURL = value => {try{const u=new URL(String(value));return ['http:','https:'].includes(u.protocol)&&u.hostname&&!u.username&&!u.password?u.href:null;}catch{return null;}};
const evidence = url => safeURL(url) ? `<a class="text-link report-evidence" href="${esc(safeURL(url))}" target="_blank" rel="noopener noreferrer">${icon('link')} Подтверждение результата</a>` : '';
const badge = status => `<span class="badge badge-${esc(status)}">${esc(STATUS[status] || status)}</span>`;
const button = (label,action,id='',type='secondary',ico='') => `<button type="button" class="btn btn-${type}" data-action="${esc(action)}"${id!==''?` data-id="${esc(id)}"`:''}>${ico?icon(ico):''}${esc(label)}</button>`;
const smallButton = (label,action,id='',type='secondary',ico='') => button(label,action,id,type,ico).replace(`btn-${type}`,`btn-${type} btn-small`);
const progress = (accepted,total,label='') => {const pct=total?Math.round(accepted/total*100):0;return `<div class="progress-line"><div class="progress-track ${pct===100?'completed':''}" role="progressbar" aria-label="Принятые задачи" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${Math.min(100,pct)}%"></span></div><span class="progress-caption">${label || `${accepted} из ${total}`}</span></div>`;};
const empty = (title,desc,ico='plan',label='',action='') => `<section class="empty-state"><div class="empty-symbol">${icon(ico)}</div><h2>${esc(title)}</h2><p>${esc(desc)}</p>${label?button(label,action,'','primary','plus'):''}</section>`;
const emptyInline = (desc,ico='check') => `<div class="empty-inline">${icon(ico)}${esc(desc)}</div>`;
const field = (label,name,value='',opts={}) => `<div class="field ${opts.full?'full':''}"><label for="f-${esc(name)}">${esc(label)}${opts.required?' <span class="muted">*</span>':''}</label>${opts.textarea?`<textarea id="f-${esc(name)}" name="${esc(name)}" ${opts.required?'required':''} maxlength="${opts.maxlength||5000}" placeholder="${esc(opts.placeholder||'')}">${esc(value)}</textarea>`:`<input id="f-${esc(name)}" name="${esc(name)}" type="${opts.type||'text'}" value="${esc(value)}" ${opts.required?'required':''} ${opts.min!=null?`min="${opts.min}"`:''} ${opts.step?`step="${opts.step}"`:''} ${opts.maxlength?`maxlength="${opts.maxlength}"`:''} placeholder="${esc(opts.placeholder||'')}" ${opts.readonly?'readonly':''}>`}${opts.help?`<small>${esc(opts.help)}</small>`:''}</div>`;
const selectField = (label,name,options,value='',full=false) => `<div class="field ${full?'full':''}"><label for="f-${esc(name)}">${esc(label)}</label><select id="f-${esc(name)}" name="${esc(name)}">${options.map(([v,l])=>`<option value="${esc(v)}" ${String(value)===String(v)?'selected':''}>${esc(l)}</option>`).join('')}</select></div>`;
const userOptions = () => (state.data?.users||[]).filter(u=>u.active!==false&&u.active!==0&&!u.disabled&&!u.disabled_at).map(u=>[u.id,u.name]);
const directionOptions = () => Object.entries(DIRECTIONS).filter(([k])=>k!=='formwork');
const blankNumber = v => v === '' || v == null ? null : Number(v);
const pendingTasks = p => {if(Array.isArray(p.proposed_tasks))return p.proposed_tasks;try{return p.proposed_tasks?JSON.parse(p.proposed_tasks):null;}catch{return null;}};
function auditDetail(event){
  let d=event.detail;if(typeof d==='string'){try{d=JSON.parse(d);}catch{return d;}}
  if(!d||typeof d!=='object')return '';
  const type=event.entity_type;
  const current=byId(({goal:'goals',plan:'plans',task:'tasks',kpi:'kpis',user:'users'})[type]||'',event.entity_id);
  if(type==='invite')return [d.name,d.email].filter(Boolean).join(' · ');
  const pieces=[];
  const name=d.title||d.after?.title||d.before?.title||current?.title||current?.name;
  if(name)pieces.push(name);
  if(type==='kpi'){
    const data=d.reported||d.after||d;
    const direction=data.direction||current?.direction;
    if(direction)pieces.push(DIRECTIONS[direction]||direction);
    const period=data.period||current?.period;if(period)pieces.push(periodName(period));
    if(data.actual_quotes!=null)pieces.push(`${number(data.actual_quotes)} КП`);
    if(data.actual_cost!=null)pieces.push(`расходы ${money(data.actual_cost)}`);
  }
  if(d.change_reason)pieces.push(d.change_reason);
  if(d.comment)pieces.push(d.comment);
  if(d.after?.revision!=null)pieces.push(`версия ${d.after.revision}`);
  return pieces.join(' · ');
}

async function api(path,{method='GET',body}={}) {
  if(browserMode()){
    if(!browserApi())throw new Error('Рабочее пространство не загрузилось. Обновите страницу.');
    return browserApi().request(path,{method,body});
  }
  const headers={Accept:'application/json'};
  if(body!==undefined)headers['Content-Type']='application/json';
  if(method!=='GET'&&state.csrf)headers['X-CSRF-Token']=state.csrf;
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),25000);
  let response;
  try {response=await fetch(`/api${path}`,{method,headers,credentials:'same-origin',body:body===undefined?undefined:JSON.stringify(body),signal:controller.signal});}
  catch(error){throw new Error(error.name==='AbortError'?'Сервер отвечает дольше обычного. Обновите данные и проверьте результат перед повтором.':'Не удалось связаться с сервером. Проверьте соединение и повторите.');}
  finally{clearTimeout(timer);}
  let data;try{data=await response.json();}catch{data={};}
  if(!response.ok){const detail=typeof data.detail==='string'?data.detail:Array.isArray(data.detail)?'Проверьте заполнение полей и допустимые значения.':`Не удалось выполнить действие (${response.status}).`;const error=new Error(detail);error.status=response.status;throw error;}
  return data;
}
function toast(message,error=false){const node=document.createElement('div');node.className=`toast${error?' error':''}`;node.innerHTML=`${icon(error?'alert':'check')}<span>${esc(message)}</span>`;$('#toast-root').append(node);setTimeout(()=>node.remove(),6000);}
function errorInForm(form,message){let box=$('.form-error',form);if(!box){box=document.createElement('div');box.className='form-error';form.prepend(box);}box.textContent=message;box.scrollIntoView({block:'nearest'});}
function setBusy(form,busy){$$('button[type=submit]',form).forEach(b=>{b.disabled=busy;if(busy){b.dataset.original=b.innerHTML;b.innerHTML='<span class="spinner"></span> Сохраняем…';}else if(b.dataset.original){b.innerHTML=b.dataset.original;delete b.dataset.original;}});}
function closeModal(){const modal=$('#dialog');if(modal?.open)modal.close();$('#modal-root').replaceChildren();state.modalContext={};}
function setMenu(open){
  document.body.classList.toggle('menu-open',open);
  $$('[data-action="toggle-menu"]').forEach(node=>node.setAttribute('aria-expanded',String(open)));
}
function modal(title,content,{subtitle='',eyebrow='',actions='',form='',wide=false,context={}}={}){
  closeModal();state.modalContext=context;
  $('#modal-root').innerHTML=`<dialog id="dialog" class="modal ${wide?'wide':''}" aria-labelledby="modal-title"><${form?'form':'div'} ${form?`id="modal-form" data-form="${esc(form)}"`:''} class="modal-inner"><header class="modal-header"><div>${eyebrow?`<div class="eyebrow">${esc(eyebrow)}</div>`:''}<h2 id="modal-title">${esc(title)}</h2>${subtitle?`<p>${esc(subtitle)}</p>`:''}</div><button class="icon-btn" type="button" data-action="close-modal" aria-label="Закрыть">${icon('close')}</button></header><div class="modal-content">${form?'<div class="form-error" role="alert"></div>':''}${content}</div>${actions?`<footer class="modal-actions">${actions}</footer>`:''}</${form?'form':'div'}></dialog>`;
  const dialog=$('#dialog');prepareTables(dialog);dialog.showModal();dialog.addEventListener('cancel',()=>{state.modalContext={};});
  if(!window.matchMedia?.('(max-width: 760px)').matches)setTimeout(()=>{$('input:not([readonly]),textarea,select',dialog)?.focus();},30);
}
const submitButton = (label='Сохранить',value='',type='primary') => `<button type="submit" class="btn btn-${type}" ${value?`value="${esc(value)}"`:''}>${esc(label)}</button>`;
const formActions = (label='Сохранить',note='') => `${note?`<span class="action-note">${esc(note)}</span>`:''}${button('Отмена','close-modal','','quiet')}${submitButton(label)}`;

function authPage(invite=null,error=''){
  document.body.classList.remove('menu-open');
  $('#app').innerHTML=`<main class="auth-layout"><section class="auth-brand-side"><div><div class="brand-mark">D<span>AYA</span></div><div class="eyebrow">Рабочее пространство COO</div></div><div class="auth-statement"><h1>От договорённостей<br>к <span>результату.</span></h1><p>Обязательства, планы команды и подтверждённые результаты в одном рабочем пространстве.</p><div class="auth-steps"><span><b>01</b> План</span><span><b>02</b> Действие</span><span><b>03</b> Приёмка</span></div></div><div class="auth-footer">Понятная ответственность. Измеримый результат.</div></section><section class="auth-form-side"><div class="auth-form-box"><div class="auth-mobile-brand"><div class="brand-mark">D<span>AYA</span></div></div><div class="eyebrow">${invite?'Приглашение в команду':'Вход в рабочее пространство'}</div><h2>${invite?esc(invite.name):'Добро пожаловать'}</h2><p>${invite?'Задайте пароль, чтобы открыть свои планы, задачи и результаты.':'Войдите, чтобы продолжить работу с планами и командой.'}</p>${invite?`<div class="auth-email">${esc(invite.email)}</div>`:''}<form data-form="${invite?'accept-invite':'login'}" id="auth-form"><div class="form-error" role="alert">${esc(error)}</div>${!invite?`<div class="field"><label for="login-email">Рабочая почта</label><input id="login-email" name="email" type="email" required autocomplete="username" placeholder="name@company.ru"></div>`:''}<div class="field"><label for="login-password">${invite?'Придумайте пароль':'Пароль'}</label><input id="login-password" name="password" type="password" required ${invite?'minlength="12" autocomplete="new-password"':'autocomplete="current-password"'} maxlength="256" placeholder="${invite?'Не менее 12 символов':'Введите пароль'}">${invite?'<small>Минимум 12 символов. Используйте отдельный пароль для рабочего пространства.</small>':''}</div>${submitButton(invite?'Присоединиться':'Войти')}<div class="auth-help">${invite?'После входа вы увидите только назначенные вам планы и задачи.':'Доступ выдаёт руководитель команды. Если вы ещё не получили приглашение, обратитесь к нему.'}</div></form></div></section></main>`;
}
async function loadData({render=true}={}){state.data=await api('/bootstrap');state.user=state.data.user;for(const k of ['users','goals','plans','tasks','reports','kpis','audit'])state.data[k]??=[];if(render)renderApp();}
async function init(){
  if(browserMode()){
    try{
      if(localMode()){
        if(!window.COO_LOCAL_API)window.COO_LOCAL_API=window.createLocalApi({initialData:window.COO_INITIAL_DATA,storageKey:'daya-coo-workspace-v1'});
      }else if(!window.COO_DEMO_API)window.COO_DEMO_API=window.createDemoApi({initialData:window.COO_DEMO_DATA,storageKey:'daya-coo-demo-v1'});
      await loadData();
      if(localMode()&&window.COO_CLOUD_WORKSPACE)await window.COO_CLOUD_WORKSPACE.initialize({onChange:()=>renderApp()});
      if(localMode())await openPeopleImport(location.hash);
    }catch(error){$('#app').innerHTML=`<main class="offline-state"><div class="brand-mark">D<span>AYA</span></div><h2>Не удалось открыть рабочее пространство</h2><p>${esc(error.message)}</p><p>Проверьте, разрешено ли этому сайту сохранять данные в браузере. Сохранённые записи не удалены.</p>${button('Повторить','retry','','primary','refresh')}</main>`;}
    return;
  }
  const token=new URLSearchParams(location.search).get('invite');
  if(token){try{const info=await api(`/invites/info?token=${encodeURIComponent(token)}`);state.inviteToken=token;authPage(info);}catch(error){authPage(null,error.message);}return;}
  try{const me=await api('/auth/me');state.user=me.user;state.csrf=me.csrf_token;await loadData();}
  catch(error){if(error.status===401){state.user=null;authPage();}else{$('#app').innerHTML=`<main class="offline-state"><div class="brand-mark">D<span>AYA</span></div><h2 style="margin-top:30px">Не удалось открыть пространство</h2><p>${esc(error.message)}</p>${button('Повторить','retry','','primary','refresh')}</main>`;}}
}
function allowedViews(){return NAV.filter(([id])=>manager()||!['goals','review','team','history'].includes(id));}
function currentView(){const hash=location.hash.slice(1);return allowedViews().some(([id])=>id===hash)?hash:(location.pathname==='/my'?'tasks':'overview');}
function storageToolbar(){
  const unavailable=(state.data.local_storage||state.data.demo_storage)==='unavailable';
  return `<details class="storage-menu ${unavailable?'storage-unavailable':''}"><summary class="btn btn-quiet btn-small" aria-label="Действия с данными">${icon(unavailable?'alert':'doc')}<span>Данные</span></summary><div class="storage-popover"><p class="storage-location">${unavailable?'Сохранение недоступно. Разрешите браузеру хранить данные.':(cloudState().connected?'Планы хранятся в этом браузере.':'Данные хранятся в этом браузере.')}</p>${smallButton('Сохранить копию','local-export','','quiet','doc')}${smallButton('Загрузить копию','local-import','','quiet')}${smallButton('О хранении данных','local-about','','quiet','info')}</div></details>`;
}

function storageAbout(){
  const legacy=Boolean(browserApi()?.hasLegacyData?.());
  modal('О хранении данных',`<div class="storage-information"><section><h3>Личное рабочее пространство</h3><p>Планы, задачи планов, показатели и история сохраняются в этом браузере. Поручения по ссылке и календарь загружаются отдельно и сохраняются в общей базе.</p></section><section><h3>Копия для сохранности и переноса</h3><p>«Сохранить копию» выгружает локальные планы и результаты в JSON-файл. Сохраните его перед сменой устройства или очисткой браузера. «Загрузить копию» заменяет локальные записи. Поручения по ссылке и календарь остаются в общей базе.</p></section><section><h3>Работа с сотрудниками</h3><p>Вы добавляете ответственных, назначаете планы и фиксируете результаты. Просмотр планов сотрудника — фильтр в вашем рабочем пространстве. Отдельные поручения по ссылке доступны сотруднику для выполнения чек-листа и передачи результата. Их ход работы виден в этой панели; доступ к остальным вашим записям сотруднику не выдаётся.</p></section><section><h3>Переход на свой домен</h3><p>Перед переносом сохраните свежую копию. В ней будут планы, результаты, показатели и история. Другой адрес открывает отдельное хранилище; перенос данных выполняется через копию.</p></section>${legacy?`<section class="muted-block"><h3>Есть записи прежней версии</h3><p>Они сохранены отдельно. Можно выгрузить прежнюю копию, не меняя текущее рабочее пространство.</p>${smallButton('Сохранить прежнюю копию','local-export-legacy','','secondary','doc')}</section>`:''}</div>`,{eyebrow:'Ваши рабочие данные',actions:`${button('Сохранить копию','local-export','','secondary','doc')}${button('Понятно','close-modal','','primary')}`});
}
function downloadCopy(snapshot,filename){
  const content=JSON.stringify(snapshot,null,2);
  const url=URL.createObjectURL(new Blob([content],{type:'application/json;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast('Копия подготовлена к сохранению');
}
function exportLocal(legacy=false){
  try{
    const snapshot=legacy?browserApi().exportLegacyData():browserApi().exportData();
    if(!snapshot)throw new Error('Прежняя копия не найдена.');
    downloadCopy(snapshot,`daya-coo-${legacy?'previous-':''}${today()}.json`);
  }catch(error){toast(error.message,true);}
}
function importLocal(){
  const input=document.createElement('input');input.type='file';input.accept='.json,application/json';
  input.addEventListener('change',async()=>{const file=input.files?.[0];if(!file)return;
    try{if(file.size>5*1024*1024)throw new Error('Размер копии не должен превышать 5 МБ.');const data=JSON.parse(await file.text());
      modal('Заменить текущие данные копией?',`<p class="detail-description">Файл «${esc(file.name)}» заменит все текущие записи в этом браузере. Это замена, а не объединение. Сначала сохраните текущую копию, если хотите оставить её для возврата.</p>`,{context:{localImport:data},actions:`${button('Сохранить текущую копию','local-export','','secondary','doc')}${button('Отмена','close-modal','','quiet')}${button('Заменить данными из файла','confirm-local-import','','primary')}`});
    }catch(error){toast(error instanceof SyntaxError?'В файле нет корректной JSON-копии приложения.':error.message,true);}
  });input.click();
}
async function openPeopleImport(hash=location.hash){
  if(!localMode()||!String(hash).startsWith('#people='))return false;
  const encoded=String(hash).slice(8);
  history.replaceState(null,'',`${location.pathname}${location.search}#team`);
  renderApp();
  try{
    if(!encoded||encoded.length>65536)throw new Error('Ссылка со списком ответственных пуста или слишком длинная.');
    if(!/^[A-Za-z0-9_-]+={0,2}$/.test(encoded))throw new Error('Не удалось прочитать список. Проверьте ссылку.');
    let payload;
    try{
      const base64=encoded.replace(/-/g,'+').replace(/_/g,'/');
      const bytes=Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length/4)*4,'=')),char=>char.charCodeAt(0));
      payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    }catch{throw new Error('Не удалось прочитать список. Проверьте ссылку.');}
    const preview=await api('/assignees/preview',{method:'POST',body:payload});
    const additions=preview.additions||[],matches=preview.matches||[],conflicts=preview.conflicts||[];
    const rows=[...additions.map(p=>({...p,label:'Будет добавлен'})),...matches.map(p=>({...p,label:'Уже есть'})),...conflicts.map(p=>({...p,label:'Требует уточнения'}))];
    const content=`<p class="people-import-summary">${additions.length?`Новых: ${additions.length}. `:''}${matches.length?`Уже в списке: ${matches.length}. `:''}${conflicts.length?'Есть различия в должностях. Добавление остановлено до уточнения списка.':'Планы, задачи и результаты сохранятся.'}</p><div class="people-preview-list">${rows.map(p=>`<article><div class="people-preview-title"><strong>${esc(p.name)}</strong><small>${esc(p.label)}</small></div>${p.position?`<p>${esc(p.position)}</p>`:''}${p.reason?`<p class="danger-text">${esc(p.reason)}</p>`:''}${p.existing?.length?`<p class="muted">В пространстве: ${p.existing.map(u=>`${esc(u.name)}${u.position?` — ${esc(u.position)}`:''}`).join('; ')}</p>`:''}</article>`).join('')}</div>`;
    modal(additions.length?'Добавить ответственных?':'Список ответственных',content,{context:{peopleImport:payload,peoplePreview:preview},actions:`${button(preview.can_import&&additions.length?'Отмена':'Закрыть','close-modal','','quiet')}${preview.can_import&&additions.length?button('Добавить','confirm-people-import','','primary','plus'):''}`});
  }catch(error){toast(error.message,true);}
  return true;
}
function prepareTables(root){
  $$('table',root).forEach(table=>{
    const labels=$$('thead th',table).map(th=>th.textContent.trim());
    $$('tbody tr',table).forEach(row=>$$('td',row).forEach((cell,index)=>{
      cell.dataset.label=labels[index]||'';
      if(index===0)cell.classList.add('mobile-cell-title');
      else if($('button,a,input',cell))cell.classList.add('mobile-cell-actions');
      if(!cell.textContent.trim()&&!$('input,button,a',cell))cell.classList.add('mobile-cell-empty');
    }));
  });
}
function mobileNavigation(){
  const items=[['overview','Обзор','grid'],['plans','Планы','plan'],['tasks','Задачи','tasks'],['calendar','Календарь','calendar']];
  const pending=state.data.tasks.filter(t=>t.status==='submitted').length;
  return `<nav class="mobile-nav" aria-label="Быстрый переход">${items.map(([id,label,ico])=>`<a href="#${id}" class="mobile-nav-item ${state.view===id?'active':''}" ${state.view===id?'aria-current="page"':''}>${icon(ico)}<span>${label}</span>${id==='review'&&pending?`<b class="mobile-nav-count" aria-label="Отчётов на проверке: ${pending}">${pending}</b>`:''}</a>`).join('')}<button type="button" class="mobile-nav-item" data-action="toggle-menu" aria-label="Открыть остальные разделы" aria-expanded="false">${icon('menu')}<span>Ещё</span></button></nav>`;
}
function renderApp(){
  if(!state.data)return;state.view=currentView();const user=state.user;
  const pending=state.data.tasks.filter(t=>t.status==='submitted').length;
  $('#app').innerHTML=`<div class="app-shell">
    <button class="sidebar-backdrop" type="button" data-action="close-menu" aria-label="Закрыть меню"></button>
    <aside class="sidebar" aria-label="Основная навигация"><div class="sidebar-brand"><div class="brand-mark">D<span>AYA</span></div><p>Управление результатом</p><button class="icon-btn sidebar-close" type="button" data-action="close-menu" aria-label="Закрыть меню">${icon('close')}</button></div><div class="nav-label">Рабочее пространство</div>
      <nav class="nav">${allowedViews().map(([id,label,ico])=>`<a class="nav-link ${state.view===id?'active':''}" href="#${id}" ${state.view===id?'aria-current="page"':''}>${icon(ico)}<span>${id==='tasks'&&!manager()?'Мои задачи':esc(navLabel(id,label))}</span>${id==='review'&&pending?`<span class="nav-count">${pending}</span>`:''}</a>`).join('')}</nav>
      <div class="sidebar-foot"><div class="sidebar-note">В плане видно обязательство.<br>В отчёте — результат.<br>В истории — решение.</div><div class="sidebar-user"><div class="avatar">${esc(initials(user.name))}</div><div class="user-copy"><strong>${esc(user.name)}</strong><small>${browserMode()?esc(user.position||'Личное пространство'):manager()?'Руководитель':'Сотрудник'}</small></div>${browserMode()?'':`<button class="icon-btn" data-action="logout" title="Выйти" aria-label="Выйти">${icon('logout')}</button>`}</div></div>
    </aside>
    <div class="main-shell"><header class="topbar"><div class="breadcrumb"><button class="icon-btn mobile-menu" data-action="toggle-menu" aria-label="Открыть меню" aria-expanded="false">${icon('menu')}</button><span>Рабочее пространство</span>${icon('chevron')}<strong class="breadcrumb-section">${esc(navLabel(state.view,NAV.find(([id])=>id===state.view)?.[1]||'Обзор'))}</strong><strong class="topbar-mobile-brand">DAYA / COO</strong></div><div class="topbar-right">${browserMode()?'':`<span class="connection-state"><i class="connection-dot"></i>Общие данные</span>`}<span class="topbar-date">${icon('calendar')}${date(today())}</span>${browserMode()?storageToolbar():'<span class="workspace-label">COO / DAYA</span>'}</div></header>
      <main class="main-content" id="main-content">${!browserMode()&&state.data.demo_mode?`<div class="demo-banner">${icon('info')}<strong>Демонстрационные данные</strong><span>Вымышленные сотрудники и показатели для знакомства</span></div>`:''}${renderView()}</main>
    </div>${mobileNavigation()}
  </div>`;
  prepareTables($('#app'));
}

function pageHeading(kicker,title,description,actions=''){return `<section class="page-heading"><div class="page-heading-copy"><div class="page-title-row"><h1>${esc(title)}</h1>${description?`<details class="page-help"><summary class="icon-btn" aria-label="О разделе «${esc(title)}»">${icon('info')}</summary><p>${esc(description)}</p></details>`:''}</div></div>${actions?`<div class="heading-actions">${actions}</div>`:''}</section>`;}
function cloudState(){return window.COO_CLOUD_WORKSPACE?.snapshot()||{connected:false,loading:false,error:'',workspace:null};}
function cloudRecords(){const snapshot=cloudState();return snapshot.workspace||{assignments:[],events:[],followups:[]};}
function cloudPlanning(kind){const rows=cloudRecords().planning;return Array.isArray(rows)?rows.filter(row=>row&&row.kind===kind):[];}
function cloudPlanningSection(kind){
  const rows=cloudPlanning(kind);if(!rows.length)return '';
  return `<section class="cloud-section"><div class="card-grid">${rows.map(row=>{
    const period=row.period_start&&row.period_end?`${date(row.period_start)} — ${date(row.period_end)}`:'';
    const top=`<div class="card-topline"><span class="direction-label">${esc(DIRECTIONS[row.direction]||'Маркетинг')}</span>${badge(row.status||'draft')}</div>`;
    if(kind==='kpi')return `<article class="kpi-card">${top}<h2>${esc(row.title||DIRECTIONS[row.direction]||'Показатель')}</h2>${period?`<p class="plan-period">${period}</p>`:''}${row.measure?`<p class="cloud-task-purpose">${esc(row.measure)}</p>`:''}<div class="cloud-planning-kpi"><span class="meta-label">Ориентир стоимости</span><strong>${row.cost_limit==null?'Не определён':money(row.cost_limit)}</strong></div><div class="kpi-secondary"><div><div class="meta-label">План сделок с КП</div><div class="meta-value">${row.planned_quotes==null?'Не утверждён':number(row.planned_quotes)}</div></div><div><div class="meta-label">Бюджет</div><div class="meta-value">${row.budget==null?'Не утверждён':money(row.budget)}</div></div></div><p class="fact-note">Плановые условия требуют согласования. Факт ещё не внесён.</p></article>`;
    const items=Array.isArray(row.items)?row.items:[];
    return `<article class="${kind==='goal'?'goal-card':'plan-card'}">${top}<h2>${esc(row.title)}</h2>${row.outcome?`<p class="goal-outcome pre-line">${esc(row.outcome)}</p>`:''}${row.measure?`<div class="cloud-planning-measure"><span class="meta-label">Показатель результата</span><p>${esc(row.measure)}</p></div>`:''}${items.length?`<div class="cloud-plan-items">${items.map(item=>`<div><strong>${esc(typeof item==='string'?item:item.title)}</strong>${typeof item==='object'&&item.expected_result?`<p>${esc(item.expected_result)}</p>`:''}</div>`).join('')}</div>`:''}${row.authority?`<details class="cloud-planning-authority"><summary>Полномочия и условия</summary><p>${esc(row.authority)}</p></details>`:''}${period?`<div class="plan-period cloud-planning-period">${icon('calendar')}${period}</div>`:''}</article>`;
  }).join('')}</div></section>`;
}
function cloudStatus(status){return {assigned:'Назначено',in_progress:'В работе',submitted:'На проверке'}[status]||'Статус уточняется';}
function cloudNotice(){const online=cloudState();return online.error?`<div class="cloud-notice error" role="alert">${esc(online.error)} ${smallButton('Обновить','cloud-refresh','','quiet','refresh')}</div>`:online.loading?'<div class="cloud-notice" role="status">Обновляем поручения и календарь…</div>':'';}
function cloudTaskCard(task){
  const done=Number.isSafeInteger(task.progress?.completed)?task.progress.completed:0,total=Number.isSafeInteger(task.progress?.total)?task.progress.total:0;
  return `<article class="cloud-task-card"><div class="card-topline"><span class="direction-label">Поручение</span><span class="badge badge-${esc(task.status==='assigned'?'planned':task.status)}">${esc(cloudStatus(task.status))}</span></div><button class="cloud-task-title" data-action="cloud-task-detail" data-id="${esc(task.id)}">${esc(task.title)}</button><div class="cloud-task-person">${icon('team')}${esc(task.assignee_display)}</div><p class="cloud-task-purpose">${esc(task.purpose)}</p><div class="cloud-task-dates"><span><small>Срок выполнения</small><strong>${task.due_date?date(task.due_date):'Срок согласуется'}</strong></span><span><small>Контроль</small><strong>${task.followup_date?date(task.followup_date):'Не назначен'}</strong></span></div><div class="cloud-progress-heading"><span>Пункты чек-листа</span><strong>${done} / ${total}</strong></div><progress class="cloud-progress" max="${Math.max(total,1)}" value="${done}" aria-label="Выполненные пункты чек-листа">${done} / ${total}</progress><div class="cloud-card-footer"><span>${task.first_opened_at?`Страница открыта ${dateTime(task.first_opened_at)}`:'Открытие пока не зафиксировано'}</span>${smallButton('Чек-лист','cloud-task-detail',task.id,'secondary','arrow')}</div></article>`;
}
function cloudAssignmentsSection(){
  const online=cloudState(),records=cloudRecords();
  if(!online.connected&&!online.error)return '';
  return `<section class="cloud-section"><div class="cloud-section-heading"><h2>Поручения сотрудникам</h2>${smallButton('Обновить','cloud-refresh','','quiet','refresh')}</div>${cloudNotice()}${records.assignments.length?`<div class="cloud-task-grid">${records.assignments.map(cloudTaskCard).join('')}</div>`:online.loading?'':emptyInline('Поручения по ссылке пока не назначены.','tasks')}</section>`;
}
function eventDateTime(value,timeZone='Europe/Moscow'){
  const parsed=new Date(value);if(!value||isNaN(parsed))return 'Время уточняется';
  try{return new Intl.DateTimeFormat('ru-RU',{timeZone,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(parsed);}catch{return dateTime(value);}
}
function calendarEventCard(event){
  const zone=event.time_zone||'Europe/Moscow',zoneLabel=zone==='Europe/Moscow'?'МСК':zone;
  const start=new Date(event.starts_at),valid=Number.isFinite(start.getTime());
  const day=valid?new Intl.DateTimeFormat('ru-RU',{timeZone:zone,day:'2-digit'}).format(start):'—';
  const month=valid?new Intl.DateTimeFormat('ru-RU',{timeZone:zone,month:'short'}).format(start):'';
  const statuses={tentative:'Предварительно',confirmed:'Подтверждено',cancelled:'Отменено'};
  const reminders=Array.isArray(event.reminders)?event.reminders:[];
  const reminderStatus={scheduled:'Запланировано',pending:'Ожидает отправки',sent:'Отправлено',failed:'Не отправлено',cancelled:'Отменено',unknown:'Доставка не подтверждена'};
  return `<article class="calendar-event"><div class="calendar-date"><strong>${esc(day)}</strong><span>${esc(month)}</span></div><div class="calendar-event-copy"><div class="calendar-event-top"><span class="direction-label">Встреча</span><span class="tag">${esc(statuses[event.status]||'Статус уточняется')}</span></div><h2>${esc(event.title)}</h2><p class="calendar-event-time">${esc(eventDateTime(event.starts_at,zone))} — ${esc(eventDateTime(event.ends_at,zone))} ${esc(zoneLabel)}</p><p class="calendar-location">${esc(event.location||'Место уточняется')}</p>${event.notes?`<p class="calendar-notes">${esc(event.notes)}</p>`:''}${safeURL(event.join_url)?`<a class="text-link" href="${esc(safeURL(event.join_url))}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Подключиться к встрече ↗</a>`:''}${reminders.length?`<div class="calendar-reminders"><span class="meta-label">Напоминания</span>${reminders.map(reminder=>`<div><span>${icon('clock')}${esc(eventDateTime(reminder.scheduled_at,zone))} ${esc(zoneLabel)}</span><small>${esc(reminderStatus[reminder.status]||'Статус уточняется')}</small></div>`).join('')}</div>`:''}</div></article>`;
}
function cloudOverview(){
  const online=cloudState(),records=cloudRecords();if(!online.connected&&!online.error)return '';
  const upcoming=[...records.events].filter(event=>event.status!=='cancelled').sort((a,b)=>String(a.starts_at).localeCompare(String(b.starts_at))).slice(0,1);
  return `<div class="cloud-overview">${cloudAssignmentsSection()}${upcoming.length?`<section class="cloud-section"><div class="cloud-section-heading"><h2>Ближайшая встреча</h2><a class="text-link text-small" href="#calendar">Календарь →</a></div>${upcoming.map(calendarEventCard).join('')}</section>`:''}</div>`;
}
function calendarView(){
  const online=cloudState(),records=cloudRecords();
  const events=[...records.events].sort((a,b)=>String(a.starts_at).localeCompare(String(b.starts_at)));
  const followups=[...records.followups].sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  return pageHeading('Планирование','Календарь','Встречи, напоминания и контроль поручений. Время указано по Москве.',online.connected?button('Обновить','cloud-refresh','','secondary','refresh'):'')+cloudNotice()+
    (!online.connected&&!online.error?empty('Календарь пока не подключён','Откройте личную ссылку рабочего пространства, чтобы увидеть встречи и поручения.','calendar'):
    `<section class="cloud-section"><div class="cloud-section-heading"><h2>Встречи</h2><span class="tag">${events.length}</span></div>${events.length?events.map(calendarEventCard).join(''):online.loading?'':emptyInline('Встречи пока не запланированы.','calendar')}</section><section class="cloud-section"><div class="cloud-section-heading"><h2>Контроль поручений</h2><span class="tag">${followups.length}</span></div>${followups.length?`<div class="panel">${followups.map(item=>`<div class="calendar-followup"><div><button class="row-title" data-action="cloud-task-detail" data-id="${esc(item.assignment_id)}">${esc(item.title)}</button><p>${esc(item.assignee_display)} · ${item.kind==='deadline_agreement'?'Согласовать срок выполнения':'Контроль результата'}</p></div><time>${date(item.date)}</time></div>`).join('')}</div>`:online.loading?'':emptyInline('Даты контроля пока не назначены.','check')}</section>`);
}
function cloudTaskDetail(id){
  const task=cloudRecords().assignments.find(item=>String(item.id)===String(id));if(!task)return;
  const completed=new Set(task.completed_ids||[]);
  const content=`<div class="detail-grid"><div><div class="meta-label">Ответственный</div><div class="meta-value">${esc(task.assignee_display)}</div></div><div><div class="meta-label">Состояние</div><div class="meta-value">${esc(cloudStatus(task.status))}</div></div><div><div class="meta-label">Срок выполнения</div><div class="meta-value">${task.due_date?date(task.due_date):'Срок согласуется'}</div></div><div><div class="meta-label">Контроль</div><div class="meta-value">${task.followup_date?date(task.followup_date):'Не назначен'}</div></div></div><div class="muted-block"><strong>Ожидаемый результат</strong><br>${esc(task.purpose)}</div><div class="cloud-detail-progress"><strong>Пункты чек-листа</strong><span>${Number(task.progress?.completed)||0} / ${Number(task.progress?.total)||0}</span></div>${(task.sections||[]).map(section=>`<details class="cloud-check-section" open><summary>${esc(section.title)}<span>${section.items.filter(item=>completed.has(item.id)).length} / ${section.items.length}</span></summary><ul>${section.items.map(item=>`<li class="${completed.has(item.id)?'is-checked':''}"><span class="cloud-check-mark" aria-label="${completed.has(item.id)?'Отмечено':'Не отмечено'}">${completed.has(item.id)?'✓':'○'}</span><span>${esc(item.text)}</span></li>`).join('')}</ul></details>`).join('')}${task.comment?`<div class="detail-section"><h3>Комментарий сотрудника</h3><p class="pre-line">${esc(task.comment)}</p></div>`:''}${evidence(task.evidence_url)}${task.status==='submitted'?'<div class="muted-block"><strong>Результат ожидает приёмки.</strong> Отметки сотрудника показывают ход выполнения.</div>':''}<p class="cloud-open-note">${task.first_opened_at?`Первое открытие страницы: ${dateTime(task.first_opened_at)} МСК`:'Открытие страницы пока не зафиксировано.'}</p>`;
  modal(task.title,content,{wide:true,eyebrow:'Поручение сотруднику',actions:button('Закрыть','close-modal','','primary')});
}
function renderView(){return ({overview:overviewView,calendar:calendarView,goals:goalsView,plans:plansView,tasks:tasksView,review:reviewView,kpis:kpisView,team:teamView,history:historyView}[state.view]||overviewView)();}
function stat(label,value,note,ico,{accent=false,suffix='',pct=null}={}){return `<article class="stat-card ${accent?'accent':''}"><div class="stat-top"><span>${esc(label)}</span>${icon(ico)}</div><div class="stat-number">${esc(value)}${suffix?`<span class="suffix">${esc(suffix)}</span>`:''}</div><div class="stat-bottom">${esc(note)}</div>${pct!=null?`<div class="micro-bar"><span style="width:${Math.max(0,Math.min(100,pct))}%"></span></div>`:''}</article>`;}
function overviewView(){
  const shared=cloudOverview();
  if(!state.data.plans.length&&!state.data.tasks.length&&!state.data.goals.length&&!state.data.kpis.length){
    return pageHeading('Ваши планы и команда',manager()?'Обзор работы':'Моя работа','Обязательства, задачи и подтверждённые результаты в одном месте.')+
      shared+(shared?'':(manager()?`<section class="workspace-start"><h2>Первый план</h2><p>Задайте результат, срок и ответственного.</p><div class="workspace-start-actions">${button('Создать план','new-plan','','primary','plus')}</div></section>`:empty('Планы ещё не назначены','Ваши планы и задачи появятся здесь после назначения руководителем.','plan')));
  }
  const active=state.data.tasks.filter(planIsActive),accepted=active.filter(t=>t.status==='accepted').length,review=active.filter(t=>t.status==='submitted'),late=active.filter(overdue),pct=active.length?Math.round(accepted/active.length*100):null;
  const attention=[...review.map(t=>({...t,attention:'review'})),...late.map(t=>({...t,attention:'late'}))].slice(0,5);
  const upcoming=active.filter(t=>!['accepted','submitted'].includes(t.status)).sort((a,b)=>a.due_date.localeCompare(b.due_date)).slice(0,4);
  return pageHeading('Контроль исполнения',manager()?'Обзор работы':'Моя работа','Планы, требующие внимания, и результаты, которые уже подтверждены.',manager()?button('Создать план','new-plan','','primary','plus'):button('Открыть задачи','go-tasks','','primary','tasks'))+
  shared+`<div class="stats-grid">${stat('Утверждённых планов',state.data.plans.filter(p=>p.status==='approved').length,'В работе у команды','plan')}${stat('Задачи приняты',pct==null?'—':pct,`${accepted} из ${active.length} задач утверждённых планов`,'check',{accent:true,suffix:pct==null?'':'%',pct})}${stat('Ожидают приёмки',review.length,'Результат отправлен на проверку','review')}${stat('Просрочено',late.length,'Срок прошёл, отчёт не передан','clock')}</div>
  <div class="dashboard-grid"><section class="panel"><div class="panel-heading"><div><h2>Требуют внимания</h2><p>Результаты на проверке и отклонения по срокам</p></div><span class="tag">${review.length+late.length}</span></div><div class="attention-list">${attention.length?attention.map(t=>`<div class="attention-row"><div class="attention-symbol ${t.attention==='late'?'danger':''}">${icon(t.attention==='late'?'alert':'review')}</div><div class="attention-copy"><button class="attention-title" data-action="${t.attention==='review'&&manager()?'review-task':'task-detail'}" data-id="${t.id}">${esc(t.title)}</button><p>${esc(userName(t.assignee_id))} · ${t.attention==='review'?'Ожидает решения':'Нужен результат или корректировка плана'}</p></div><span class="attention-date ${t.attention==='late'?'danger-text':''}">${date(t.due_date)}</span></div>`).join(''):emptyInline('Все текущие задачи под контролем. Новые отчёты появятся здесь.')}</div><div class="panel-footer"><span>Самоотчёт сотрудника проходит приёмку</span><a class="text-link" href="#${manager()?'review':'tasks'}">${manager()?'К приёмке':'К задачам'} →</a></div></section>
  <section class="panel"><div class="panel-heading"><div><h2>Ближайшие сроки</h2><p>По утверждённым планам</p></div>${icon('calendar')}</div><div class="panel-body">${upcoming.length?upcoming.map(t=>`<div class="simple-line"><div><button class="row-title" data-action="task-detail" data-id="${t.id}">${esc(t.title)}</button><br><small>${esc(userName(t.assignee_id))}</small></div><span class="nowrap ${overdue(t)?'danger-text':'muted'}">${date(t.due_date)}</span></div>`).join(''):emptyInline('После утверждения плана здесь появятся сроки задач.','calendar')}</div></section></div>
  <section class="panel section-gap"><div class="panel-heading"><div><h2>${manager()?'Обязательства и планы':'Мои планы'}</h2><p>Что должно измениться благодаря работе команды</p></div><a class="text-link text-small" href="#plans">Все планы →</a></div><div class="panel-body">${state.data.plans.length?state.data.plans.slice(0,4).map(p=>{const tasks=planTasks(p.id);return `<div class="simple-line"><div><button class="row-title" data-action="plan-detail" data-id="${p.id}">${esc(p.title)}</button><br><small>${esc(userName(p.assignee_id))} · ${date(p.period_start)} — ${date(p.period_end)}</small></div><div style="min-width:160px">${p.status==='draft'?badge(p.status):progress(tasks.filter(t=>t.status==='accepted').length,tasks.length)}</div></div>`;}).join(''):emptyInline(manager()?'Начните с обязательства и первого плана сотрудника.':'Руководитель ещё не назначил вам план.','plan')}</div></section><p class="legend-note">Процент принятых задач показывает выполнение работ. Выполнение плана КП и премия рассчитываются отдельно в разделе показателей.</p>`;
}
function goalsView(){return pageHeading('От стратегии к работе','Обязательства COO','Ожидаемый результат для компании, показатель и необходимые полномочия.',button('Добавить обязательство','new-goal','','primary','plus'))+cloudPlanningSection('goal')+(state.data.goals.length?`<div class="card-grid">${state.data.goals.map(g=>`<article class="goal-card"><div class="card-topline"><span class="direction-label">${esc(DIRECTIONS[g.direction]||g.direction)}</span><button class="icon-btn" data-action="edit-goal" data-id="${g.id}" aria-label="Изменить обязательство">${icon('edit')}</button></div><h2>${esc(g.title)}</h2><p class="goal-outcome pre-line">${esc(g.outcome)}</p><div class="goal-meta"><div><div class="meta-label">Показатель</div><div class="meta-value">${esc(g.measure||'Не определён')}</div></div><div><div class="meta-label">Ориентир</div><div class="meta-value">${g.target==null?'Не определён':`${number(g.target)} ${esc(g.unit||'')}`}</div>${g.baseline!=null?`<small class="muted">Исходно: ${number(g.baseline)} ${esc(g.unit||'')}</small>`:''}</div></div>${g.authority?`<div class="authority"><strong>Полномочия и условия</strong><br>${esc(g.authority)}</div>`:''}<div class="goal-card-footer"><span>${date(g.period_start)} — ${date(g.period_end)}</span><span>${state.data.plans.filter(p=>p.goal_id===g.id).length} планов</span></div></article>`).join('')}</div>`:cloudPlanning('goal').length?'':empty('Первое обязательство','Запишите, какой результат вы берёте в управление и что для этого нужно компании.','target','Добавить обязательство','new-goal'));}
function plansView(){
  if(!state.data.plans.length){
    return pageHeading('Период и ответственность','Планы команды','Утверждённая версия действует, пока новая не принята.')+cloudPlanningSection('plan')+
      (cloudPlanning('plan').length?'':empty('Планы ещё не добавлены',manager()?'Выберите ответственного, период и ожидаемый результат. Затем добавьте задачи и утвердите план.':'Ваши планы появятся здесь после назначения руководителем.','plan',manager()?'Создать план':'',manager()?'new-plan':''));
  }
  let plans=state.data.plans;if(state.filters.planStatus!=='all')plans=plans.filter(p=>p.status===state.filters.planStatus);if(manager()&&state.filters.assignee!=='all')plans=plans.filter(p=>String(p.assignee_id)===state.filters.assignee);
  return pageHeading('Период и ответственность','Планы команды','Утверждённая версия действует, пока новая не принята.',manager()?button('Создать план','new-plan','','primary','plus'):'')+cloudPlanningSection('plan')+
  `<div class="toolbar"><div class="segmented">${[['all','Все'],['draft','Черновики'],['approved','В работе'],['closed','Закрытые']].map(([value,label])=>`<button data-action="filter-plan" data-value="${value}" class="${state.filters.planStatus===value?'active':''}">${label}</button>`).join('')}</div><div class="toolbar-right">${manager()?`<label class="person-filter"><span>Планы сотрудника</span><select ${browserMode()?'data-local-user':'data-filter="assignee"'} aria-label="Планы сотрудника"><option value="all">Все сотрудники</option>${state.data.users.map(u=>`<option value="${u.id}" ${state.filters.assignee===String(u.id)?'selected':''}>${esc(u.name)}</option>`).join('')}</select></label>`:''}<span class="filter-summary">Планов: ${plans.length}</span></div></div>`+
  (plans.length?`<div class="card-grid">${plans.map(p=>{const tasks=planTasks(p.id),accepted=tasks.filter(t=>t.status==='accepted').length;return `<article class="plan-card"><div class="card-topline"><span class="direction-label">${esc(DIRECTIONS[p.direction]||p.direction)}</span>${badge(p.status)}</div><h2>${esc(p.title)}</h2><div class="plan-period">${icon('calendar')}${date(p.period_start)} — ${date(p.period_end)}</div>${p.goal_id?`<div class="plan-goal">${esc(byId('goals',p.goal_id)?.title||'Связано с обязательством')}</div>`:''}<div class="plan-owner"><div class="avatar">${esc(initials(userName(p.assignee_id)))}</div>${esc(userName(p.assignee_id))}</div>${progress(accepted,tasks.length,p.status==='draft'?`${tasks.length} задач в черновике`:`${accepted} из ${tasks.length} принято`)}${pendingTasks(p)?'<div class="pending-version">Предложены изменения. Требуется утверждение.</div>':''}<div class="plan-card-footer"><span class="tag">Версия ${esc(p.revision)}</span>${smallButton('Открыть план','plan-detail',p.id,'secondary','arrow')}</div></article>`;}).join('')}</div>`:empty(state.data.plans.length||state.filters.assignee!=='all'?'Нет планов по выбранным условиям':'Планы ещё не добавлены',manager()?'Выберите сотрудника, период и обязательство. Затем добавьте задачи и утвердите план.':'Ваши планы появятся здесь после назначения руководителем.','plan',manager()?'Создать план':'',manager()?'new-plan':''));
}
function filteredTasks(){
  let tasks=state.data.tasks;
  const f=state.filters;if(f.taskStatus!=='all')tasks=tasks.filter(t=>f.taskStatus==='overdue'?overdue(t):t.status===f.taskStatus);
  if(f.assignee!=='all')tasks=tasks.filter(t=>String(t.assignee_id)===f.assignee);
  if(f.direction!=='all')tasks=tasks.filter(t=>byId('plans',t.plan_id)?.direction===f.direction);
  if(f.taskPeriod==='month')tasks=tasks.filter(t=>t.due_date.slice(0,7)===today().slice(0,7));
  if(f.taskPeriod==='week'){const d=new Date(`${today()}T12:00:00Z`);const delta=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-delta);const first=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+6);const last=d.toISOString().slice(0,10);tasks=tasks.filter(t=>t.due_date>=first&&t.due_date<=last);}
  return [...tasks].sort((a,b)=>(a.status==='accepted')-(b.status==='accepted')||a.due_date.localeCompare(b.due_date));
}
function taskActions(t){const p=byId('plans',t.plan_id);if(t.status==='submitted'&&manager())return smallButton('Проверить','review-task',t.id,'primary');if(p?.status==='approved'&&['planned','in_progress','returned'].includes(t.status))return smallButton('Отчитаться','report-task',t.id);return smallButton('Подробнее','task-detail',t.id,'quiet');}
function tasksView(){const tasks=filteredTasks();const heading=pageHeading('Действия и результат',manager()?'Задачи команды':'Мои задачи','Завершённой считается задача, результат которой принят руководителем.',manager()?button('Поставить задачу','new-task','','primary','plus'):'');
  if(!state.data.tasks.length&&cloudRecords().assignments.length)return heading+cloudAssignmentsSection();
  return heading+
  cloudAssignmentsSection()+
  `<div class="toolbar"><div class="toolbar-left"><div class="segmented">${[['all','Все сроки'],['week','Неделя'],['month','Месяц']].map(([value,label])=>`<button data-action="filter-period" data-value="${value}" class="${state.filters.taskPeriod===value?'active':''}">${label}</button>`).join('')}</div><select aria-label="Статус задач" data-filter="taskStatus">${[['all','Все статусы'],['overdue','Просрочено'],...Object.entries(STATUS).filter(([k])=>!['draft','approved','closed'].includes(k))].map(([k,v])=>`<option value="${k}" ${state.filters.taskStatus===k?'selected':''}>${v}</option>`).join('')}</select></div><div class="toolbar-right">${manager()?`<select aria-label="Сотрудник" data-filter="assignee"><option value="all">Все сотрудники</option>${state.data.users.map(u=>`<option value="${u.id}" ${state.filters.assignee===String(u.id)?'selected':''}>${esc(u.name)}</option>`).join('')}</select>`:''}<span class="filter-summary">${tasks.length} задач</span></div></div>`+
  (tasks.length?`<div class="table-wrap"><table><thead><tr><th>Задача и результат</th>${manager()?'<th>Сотрудник</th>':''}<th>Срок</th><th>Состояние</th><th class="text-right">Действие</th></tr></thead><tbody>${tasks.map(t=>`<tr><td class="table-main"><button class="row-title" data-action="task-detail" data-id="${t.id}">${esc(t.title)}${t.priority==='high'?`<span class="priority-mark" title="Высокий приоритет">${icon('flag')}</span>`:''}</button><p>${esc(t.expected_result)}</p></td>${manager()?`<td><div class="cell-person"><div class="avatar">${esc(initials(userName(t.assignee_id)))}</div><span>${esc(userName(t.assignee_id))}</span></div></td>`:''}<td class="cell-date ${overdue(t)?'overdue':''}">${date(t.due_date)}${overdue(t)?'<small class="danger-text">Срок прошёл</small>':''}</td><td><div class="status-stack">${badge(t.status)}${byId('plans',t.plan_id)?.status==='draft'?'<span class="text-small muted">План не утверждён</span>':''}</div></td><td><div class="cell-actions">${taskActions(t)}</div></td></tr>`).join('')}</tbody></table></div>`:empty('Нет задач по выбранным условиям',state.data.tasks.length?'Измените период или фильтр, чтобы увидеть остальные задачи.':manager()?'Добавьте задачу в черновик плана. После утверждения можно будет зафиксировать результат.':'Назначенные вам задачи появятся здесь.','tasks',manager()&&!state.data.tasks.length?'Поставить задачу':'',manager()&&!state.data.tasks.length?'new-task':''));}
function reviewView(){const tasks=state.data.tasks.filter(t=>t.status==='submitted');return pageHeading('Подтверждённый результат','Приёмка результатов','Проверьте результат по критерию задачи. Примите его или верните с замечанием.')+(tasks.length?tasks.map(t=>{const r=latestReport(t);return `<article class="review-card"><div class="review-card-top"><div class="cell-person"><div class="avatar">${esc(initials(userName(t.assignee_id)))}</div><span>${esc(userName(t.assignee_id))}</span></div><span class="report-date">${dateTime(r?.created_at)}</span></div><h2>${esc(t.title)}</h2><p class="criteria"><strong>Ожидалось:</strong> ${esc(t.expected_result)}</p><div class="report-copy">${esc(r?.text||'Текст отчёта отсутствует')}</div>${evidence(r?.evidence_url)}<div class="button-row">${button('Проверить результат','review-task',t.id,'primary','review')}${smallButton('Открыть задачу','task-detail',t.id,'quiet')}</div></article>`;}).join(''):empty('Все отчёты рассмотрены','Новые результаты появятся здесь после отправки задачи на проверку.','review'));}
function kpisView(){return pageHeading('Экономика результата','Показатели и мотивация','План, факт и стоимость КП отдельно по направлениям.',manager()?button('Добавить показатель','new-kpi','','primary','plus'):'')+cloudPlanningSection('kpi')+`<details class="section-explainer"><summary>Как считаются стоимость КП и премия</summary><p>По бытовкам и аренде опалубки исходный ориентир — 3 500 ₽ за учтённую сделку с переданным клиенту КП. По бытовкам премия — 10% положительной экономии при выполнении плана КП и требований к качеству. Итог требует подтверждения данных и закрытия месяца. По опалубке условия мотивации определяются отдельно.</p></details>`+(state.data.kpis.length?`<div class="card-grid">${state.data.kpis.map(k=>{const c=k.calculation||{};return `<article class="kpi-card"><div class="card-topline"><span class="direction-label">${esc(periodName(k.period))}</span>${badge(k.status)}</div><h2>${esc(DIRECTIONS[k.direction]||k.direction)}</h2><div class="kpi-owner">${esc(userName(k.assignee_id))}</div><div class="kpi-primary"><div><div class="label">Сделки с КП</div><div class="number">${number(k.actual_quotes)} <small>/ ${number(k.planned_quotes)}</small></div></div><div><div class="label">Стоимость КП</div><div class="number">${c.cost_per_quote==null?'—':number(c.cost_per_quote)} ${c.cost_per_quote==null?'':'<small>₽</small>'}</div></div></div>${k.planned_quotes>0?(k.actual_quotes==null?`<div class="muted text-small">Факт ещё не внесён. План: ${number(k.planned_quotes)} КП</div>`:progress(k.actual_quotes,k.planned_quotes,percent(c.completion_percent))):`<div class="muted text-small">План количества КП ещё не задан</div>`}<div class="kpi-secondary"><div><div class="meta-label">Расходы</div><div class="meta-value">${money(k.actual_cost)}</div></div><div><div class="meta-label">Ориентир стоимости</div><div class="meta-value">${k.cost_limit==null?'Не определён':money(k.cost_limit)}</div></div></div><div class="bonus-box ${c.eligible?'eligible':''}"><div class="bonus-top"><span class="meta-label">${k.status==='closed'?'Начисленная премия':'Предварительная премия'}</span><span class="bonus-value">${money(k.status==='closed'?c.awarded_bonus:c.estimated_bonus)}</span></div><p>${esc(c.reason||'Для расчёта нужны план и фактические данные.')}</p></div><p class="fact-note">${k.fact_verified?'Фактические данные подтверждены руководителем':k.actual_quotes==null?'Фактические данные не введены':'Фактические данные ожидают подтверждения'}</p><div class="button-row">${manager()&&k.status==='draft'?`${smallButton('Задать план','edit-kpi-plan',k.id)}${smallButton('Утвердить','approve-kpi',k.id,'primary')}`:''}${k.status!=='closed'?smallButton('Внести факт','kpi-fact',k.id):''}${manager()&&k.actual_quotes!=null&&!k.fact_verified?smallButton('Подтвердить факт','verify-kpi',k.id):''}${manager()&&k.fact_verified&&k.status==='approved'?smallButton('Закрыть месяц','close-kpi',k.id):''}</div></article>`;}).join('')}</div>`:cloudPlanning('kpi').length?'':empty('Показатели ещё не добавлены',manager()?'Создайте показатель на месяц и задайте план, когда он будет согласован. Неизвестные значения можно оставить пустыми.':'Показатели и условия мотивации появятся после назначения руководителем.','chart',manager()?'Добавить показатель':'',manager()?'new-kpi':''));}
function teamView(){
  if(browserMode())return pageHeading('','Ответственные','Записи для назначения планов и контроля. Все изменения в этом пространстве ведёте вы.',button('Добавить','new-invite','','primary','plus'))+
    `<section class="people-list" aria-label="Ответственные">${state.data.users.map(u=>{
      const disabled=u.active===false||u.active===0||u.disabled||u.disabled_at;
      return `<article class="person-row"><div class="person-identity"><div class="avatar">${esc(initials(u.name))}</div><div class="person-copy"><h2>${esc(u.name)}</h2>${u.position?`<p class="person-position">${esc(u.position)}</p>`:''}${disabled?'<span class="person-archived">В архиве</span>':''}</div></div><div class="person-actions">${smallButton('Задачи','local-user-tasks',u.id,'secondary')}<button type="button" class="icon-btn" data-action="person-detail" data-id="${esc(u.id)}" aria-label="Подробнее: ${esc(u.name)}">${icon('chevron')}</button></div></article>`;
    }).join('')}</section>`;
  return pageHeading('Личный доступ','Команда','У каждого сотрудника свой кабинет, планы и история результатов.',button('Пригласить сотрудника','new-invite','','primary','plus'))+
    `<div class="table-wrap"><table><thead><tr><th>Сотрудник</th><th>Роль</th><th>Планы в работе</th><th>Доступ</th><th></th></tr></thead><tbody>${state.data.users.map(u=>{
      const disabled=u.active===false||u.active===0||u.disabled||u.disabled_at;
      return `<tr><td><div class="cell-person"><div class="avatar">${esc(initials(u.name))}</div><div><strong>${esc(u.name)}</strong><br><small class="muted">${esc(u.email)}</small></div></div></td><td>${u.role==='manager'?'Руководитель':'Сотрудник'}</td><td>${state.data.plans.filter(p=>p.assignee_id===u.id&&p.status==='approved').length}</td><td><span class="badge ${disabled?'badge-draft':'badge-accepted'}">${disabled?'Отключён':'Активен'}</span></td><td class="text-right">${String(u.id)!==String(state.user.id)&&u.role!=='manager'&&!disabled?smallButton('Отключить доступ','disable-user',u.id,'quiet'):''}</td></tr>`;
    }).join('')}</tbody></table></div><div class="muted-block section-gap">Ссылка на кабинет сотрудника: <strong>${esc(location.origin)}/my</strong>. Кабинет открывается после входа и показывает только доступные сотруднику данные. Приглашение позволяет один раз задать пароль.</div>`;
}
function personDetail(id){
  const u=byId('users',id);if(!u)return;
  const disabled=u.active===false||u.active===0||u.disabled||u.disabled_at;
  const email=u.email&&!String(u.email).endsWith('@workspace.invalid')?u.email:'';
  modal(u.name,`<div class="person-detail"><div><div class="meta-label">Должность</div><p class="detail-description">${esc(u.position||'Не указана')}</p></div>${email?`<div><div class="meta-label">Контакт</div><p class="detail-description">${esc(email)}</p></div>`:''}<p class="muted text-small">Планов в работе: ${state.data.plans.filter(p=>p.assignee_id===u.id&&p.status==='approved').length}${disabled?' · В архиве':''}</p></div>`,{actions:`${String(u.id)!==String(state.user.id)&&u.role!=='manager'&&!disabled?smallButton('Убрать из активных','disable-user',u.id,'quiet'):''}${button('Задачи','local-user-tasks',u.id,'primary')}${button('Закрыть','close-modal','','quiet')}`});
}

function historyView(){const names={goal_created:'Создано обязательство',goal_updated:'Обновлено обязательство',plan_created:'Создан план',plan_approved:'Утверждён план',plan_revised:'Предложено изменение плана',plan_closed:'Закрыт план',task_created:'Добавлена задача',task_started:'Задача взята в работу',report_submitted:'Отправлен результат',report_accepted:'Результат принят',report_returned:'Результат возвращён',kpi_created:'Создан показатель',kpi_plan_updated:'Изменён план показателя',kpi_approved:'Утверждён план показателя',kpi_fact_updated:'Внесены фактические данные',kpi_verified:'Факт подтверждён',kpi_closed:'Закрыт месяц',invite_created:browserMode()?'Добавлен сотрудник':'Создано приглашение',invite_accepted:'Сотрудник присоединился',user_disabled:browserMode()?'Сотрудник убран из активных':'Доступ сотрудника отключён'};return pageHeading('Прозрачность решений','История изменений','Кто изменил план, передал результат или подтвердил его.')+(state.data.audit.length?`<section class="panel"><div class="history-list">${[...state.data.audit].sort((a,b)=>Number(b.id)-Number(a.id)).map(a=>`<article class="history-item"><span class="history-marker"></span><div><h3>${esc(names[a.action]||a.action)}</h3><p>${esc(a.actor_name||'Система')}${auditDetail(a)?` · ${esc(auditDetail(a))}`:''}</p></div><time>${dateTime(a.created_at)}</time></article>`).join('')}</div></section>`:empty('История пока пуста','Здесь сохраняются изменения планов, отчёты и решения по результатам.','history'));}

function goalForm(id){const g=id?byId('goals',id):{};if(!g)return;modal(id?'Изменить обязательство':'Новое обязательство',`<div class="form-grid">${field('Название','title',g.title,{full:true,required:true,maxlength:200,placeholder:'Какой результат беру в управление'})}${selectField('Направление','direction',directionOptions(),g.direction||'marketing',true)}${field('Что получит компания','outcome',g.outcome,{textarea:true,full:true,required:true,maxlength:3000,placeholder:'Измеримое улучшение или готовое решение'})}${field('Показатель результата','measure',g.measure,{full:true,required:true,maxlength:300,placeholder:'По чему проверяем результат'})}${field('Исходное значение','baseline',g.baseline,{type:'number',step:'any',placeholder:'Если известно'})}${field('Целевое значение','target',g.target,{type:'number',step:'any',placeholder:'Если согласовано'})}${field('Единица измерения','unit',g.unit,{full:true,maxlength:60,placeholder:'₽, %, количество, дни'})}${field('Начало периода','period_start',g.period_start||today(),{type:'date',required:true})}${field('Конец периода','period_end',g.period_end||`${today().slice(0,4)}-12-31`,{type:'date',required:true})}${field('Необходимые полномочия и условия','authority',g.authority,{full:true,textarea:true,maxlength:3000,placeholder:'Какие решения, ресурсы и взаимодействие нужны'})}</div>`,{form:'goal',actions:formActions(),context:{id,version:g.version},wide:true,eyebrow:'Результат для компании'});}
function newPlan(){modal('Новый план',`<div class="form-grid">${field('Название плана','title','',{full:true,required:true,maxlength:200,placeholder:'Направление и ожидаемый результат периода'})}${selectField('Ответственный','assignee_id',userOptions(),state.filters.assignee==='all'?state.user.id:state.filters.assignee)}${selectField('Направление','direction',directionOptions(),'marketing')}${selectField('Связь с обязательством COO','goal_id',[['','Без связи'],...state.data.goals.map(g=>[g.id,g.title])],'',true)}${field('Начало периода','period_start',today().slice(0,7)+'-01',{type:'date',required:true})}${field('Конец периода','period_end',monthEnd(today()),{type:'date',required:true})}</div><div class="muted-block">Сначала создаём черновик. Затем добавляем задачи с проверяемым результатом и утверждаем план.</div>`,{form:'plan',actions:formActions('Создать черновик'),eyebrow:'Планирование'});}
function planDetail(id){const p=byId('plans',id);if(!p)return;const tasks=planTasks(id),proposed=pendingTasks(p);modal(p.title,`<div class="detail-grid"><div><div class="meta-label">Сотрудник</div><div class="meta-value">${esc(userName(p.assignee_id))}</div></div><div><div class="meta-label">Состояние</div><div class="meta-value">${badge(p.status)} <span class="tag">Версия ${p.revision}</span></div></div><div><div class="meta-label">Период</div><div class="meta-value">${date(p.period_start)} — ${date(p.period_end)}</div></div><div><div class="meta-label">Направление</div><div class="meta-value">${esc(DIRECTIONS[p.direction]||p.direction)}</div></div></div>${p.goal_id?`<div class="muted-block">Обязательство: <strong>${esc(byId('goals',p.goal_id)?.title||'Связано')}</strong></div>`:''}${proposed?`<div class="detail-note"><strong>Предложена новая версия</strong><br>${esc(p.change_reason||'Изменение плана')}<br>Название: ${esc(p.proposed_title||p.title)}<br>Период: ${date(p.proposed_period_start||p.period_start)} — ${date(p.proposed_period_end||p.period_end)}<br>Задач в предложении: ${proposed.length}. Текущая версия продолжает действовать.</div>`:''}<div class="detail-section"><div class="card-topline"><h3>Задачи плана</h3>${manager()&&p.status==='draft'&&!proposed?smallButton('Добавить','new-task',p.id,'secondary','plus'):''}</div>${tasks.length?`<div class="detail-list">${tasks.map(t=>`<article class="detail-task"><div class="detail-task-top"><h4>${esc(t.title)}</h4>${badge(t.status)}</div><p>${esc(t.expected_result)}</p><div class="detail-task-footer"><span class="${overdue(t)?'danger-text':''}">Срок: ${date(t.due_date)}</span>${taskActions(t)}</div></article>`).join('')}</div>`:emptyInline('В этом плане пока нет задач.','tasks')}</div>${proposed?`<div class="detail-section"><h3>Предложенный состав задач</h3><div class="detail-list">${proposed.map(t=>`<div class="detail-task"><h4>${esc(t.title)}</h4><p>${esc(t.expected_result)}</p><p>Срок: ${date(t.due_date)}</p></div>`).join('')}</div></div>`:''}`,{wide:true,eyebrow:'План сотрудника',actions:`${manager()&&p.status!=='closed'?smallButton(proposed?'Изменить предложение':'Изменить план','revise-plan',p.id,'secondary','edit'):''}${manager()&&(p.status==='draft'||proposed)?button(proposed?'Утвердить новую версию':'Утвердить план','approve-plan',p.id,'primary','check'):''}${manager()&&p.status==='approved'&&!proposed?smallButton('Закрыть план','close-plan',p.id):''}${button('Закрыть','close-modal','','quiet')}`});}
function newTask(planId){const plans=state.data.plans.filter(p=>p.status==='draft'&&!pendingTasks(p));if(!plans.length){toast('Для новой задачи сначала создайте черновик плана.');newPlan();return;}const selected=plans.find(p=>String(p.id)===String(planId))||plans[0];modal('Новая задача',`<div class="form-grid">${selectField('План','plan_id',plans.map(p=>[p.id,`${p.title} · ${userName(p.assignee_id)}`]),selected.id,true)}${field('Что сделать','title','',{full:true,required:true,maxlength:200,placeholder:'Конкретное действие'})}${field('Какой результат предъявить','expected_result','',{full:true,textarea:true,required:true,maxlength:3000,placeholder:'Что руководитель сможет проверить и принять'})}${field('Срок','due_date',selected.period_end,{type:'date',required:true})}${selectField('Приоритет','priority',[['normal','Обычный'],['high','Высокий']],'normal')}</div>`,{form:'task',actions:formActions('Добавить задачу'),context:{returnPlan:selected.id},eyebrow:'Проверяемый результат'});}
function revisionTask(t={},i=1){const locked=Boolean(t.id&&state.data.reports.some(r=>r.task_id===t.id));return `<section class="revision-task" ${t.id?`data-task-id="${esc(t.id)}"`:''}><div class="revision-task-head"><span>Задача <span class="task-counter">${i}</span>${t.id?' · из текущего плана':''}</span>${locked?'<span class="text-small muted">Есть отчёт, изменения закрыты</span>':`<button class="icon-btn" type="button" data-action="remove-revision-task" aria-label="Убрать задачу из предложения">${icon('trash')}</button>`}</div><fieldset class="form-grid revision-fields" ${locked?'disabled':''}>${field('Название','revision_title_'+i,t.title,{required:true,full:true,maxlength:200})}${field('Ожидаемый результат','revision_result_'+i,t.expected_result,{required:true,full:true,textarea:true,maxlength:3000})}${field('Срок','revision_due_'+i,t.due_date||state.modalContext.revisionEnd||today(),{required:true,type:'date'})}${selectField('Приоритет','revision_priority_'+i,[['normal','Обычный'],['high','Высокий']],t.priority||'normal')}</fieldset></section>`;}
function revisePlan(id){const p=byId('plans',id);if(!p)return;const tasks=pendingTasks(p)||planTasks(id);const end=p.proposed_period_end||p.period_end;modal('Изменение плана',`<div class="detail-note">Изменения сохранятся отдельным предложением. Текущие сроки и задачи останутся действующими до утверждения новой версии. Задачи с отчётами сохраняются без изменений; дополнительную работу добавьте новой задачей.</div><div class="form-grid">${field('Название плана','title',p.proposed_title||p.title,{required:true,full:true,maxlength:200})}${field('Начало периода','period_start',p.proposed_period_start||p.period_start,{type:'date',required:true})}${field('Конец периода','period_end',end,{type:'date',required:true})}${field('Причина изменения','change_reason',p.change_reason||'',{required:true,full:true,textarea:true,maxlength:2000,placeholder:'Что изменилось и почему нужен новый план'})}</div><div class="field-heading">Состав задач новой версии</div><div id="revision-tasks">${tasks.map((t,i)=>revisionTask(t,i+1)).join('')}</div><div class="button-row" style="margin-top:16px">${smallButton('Добавить задачу','add-revision-task','','secondary','plus')}</div>`,{form:'revise-plan',wide:true,actions:formActions('Сохранить предложение'),context:{id:p.id,revision:p.revision,revisionEnd:end},eyebrow:`Текущая версия ${p.revision}`});}
function taskDetail(id){const t=byId('tasks',id);if(!t)return;const plan=byId('plans',t.plan_id),reports=state.data.reports.filter(r=>r.task_id===t.id).sort((a,b)=>Number(b.id)-Number(a.id));modal(t.title,`<div class="detail-grid"><div><div class="meta-label">Сотрудник</div><div class="meta-value">${esc(userName(t.assignee_id))}</div></div><div><div class="meta-label">Состояние</div><div class="meta-value">${badge(t.status)}</div></div><div><div class="meta-label">Срок</div><div class="meta-value ${overdue(t)?'danger-text':''}">${date(t.due_date)}</div></div><div><div class="meta-label">План</div><div class="meta-value">${esc(plan?.title||'—')}</div></div></div><div class="detail-section"><h3>Какой результат ожидается</h3><p class="detail-description">${esc(t.expected_result)}</p></div>${reports.length?`<div class="detail-section"><h3>Отчёты и решения</h3>${reports.map(r=>`<div class="report-history-item"><div class="report-history-top"><span>${esc(userName(r.author_id))} · ${dateTime(r.created_at)}</span>${badge(r.status)}</div><p class="pre-line">${esc(r.text)}</p>${evidence(r.evidence_url)}${r.review_comment?`<div class="review-note">${esc(r.review_comment)}</div>`:''}</div>`).join('')}</div>`:''}`,{eyebrow:esc(DIRECTIONS[plan?.direction]||'Задача'),actions:`${plan?.status==='approved'&&['planned','returned'].includes(t.status)?button('Взять в работу','start-task',t.id,'secondary'):''}${plan?.status==='approved'&&['planned','in_progress','returned'].includes(t.status)?button('Отправить результат','report-task',t.id,'primary','send'):''}${manager()&&t.status==='submitted'?button('Проверить','review-task',t.id,'primary','review'):''}${button('Закрыть','close-modal','','quiet')}`});}
function reportTask(id){const t=byId('tasks',id);if(!t)return;modal('Результат задачи',`<div class="muted-block"><strong>${esc(t.title)}</strong><br>${esc(t.expected_result)}</div><div class="form-grid">${field('Что сделано и какой результат получен','text','',{textarea:true,full:true,required:true,maxlength:10000,placeholder:'Опишите фактический результат и отклонения, если они есть'})}${field('Ссылка на подтверждение','evidence_url','',{type:'url',full:true,maxlength:2000,placeholder:'https://…',help:'Документ, отчёт или другая проверяемая работа. Поле необязательное.'})}</div>`,{form:'report',actions:formActions('Отправить на проверку','Задача будет завершена после приёмки результата.'),context:{id:t.id,version:t.version},eyebrow:'Отчёт сотрудника'});}
function reviewTask(id){const t=byId('tasks',id);const r=t&&latestReport(t);if(!r){toast('Отчёт не найден. Обновите данные.',true);return;}modal('Проверка результата',`<div class="muted-block"><strong>${esc(t.title)}</strong><br>Критерий: ${esc(t.expected_result)}</div><div class="detail-section"><div class="card-topline"><span class="meta-label">${esc(userName(t.assignee_id))}</span><span class="text-small muted">${dateTime(r.created_at)}</span></div><p class="detail-description">${esc(r.text)}</p>${evidence(r.evidence_url)}</div><div class="detail-section">${field('Комментарий к решению','comment','',{textarea:true,full:true,maxlength:3000,placeholder:'При возврате обязательно укажите, что нужно доработать'})}</div>`,{form:'review',wide:true,actions:`${button('Отмена','close-modal','','quiet')}${submitButton('Вернуть на доработку','returned','danger')}${submitButton('Принять результат','accepted','success')}`,context:{id:r.id,taskVersion:t.version},eyebrow:'Приёмка'});}
function newKpi(){modal('Показатель маркетинга',`<div class="form-grid">${selectField('Сотрудник','assignee_id',userOptions(),state.user.id,true)}${selectField('Направление','direction',[['cabins','Бытовки'],['formwork','Аренда опалубки']],'cabins')}${field('Месяц','period',today().slice(0,7),{type:'month',required:true})}${field('План сделок с КП','planned_quotes','',{type:'number',min:1,step:1,placeholder:'Пока не определён'})}${field('Ориентир стоимости КП, ₽','cost_limit',3500,{type:'number',min:0.01,step:0.01})}</div><div class="muted-block">Можно сохранить черновик без количества КП. До утверждения плана расчёт начисленной премии недоступен. Для обоих направлений исходный ориентир — 3 500 ₽. По опалубке условия мотивации определяются отдельно.</div>`,{form:'new-kpi',actions:formActions('Создать показатель'),eyebrow:'План и факт'});}
function kpiPlan(id){const k=byId('kpis',id);if(!k)return;modal('План по сделкам с КП',`<div class="muted-block">${esc(DIRECTIONS[k.direction])} · ${esc(periodName(k.period))}<br>${esc(userName(k.assignee_id))}</div><div class="form-grid">${field('План сделок с КП','planned_quotes',k.planned_quotes,{type:'number',min:1,step:1,placeholder:'Пока не определён'})}${field('Ориентир стоимости КП, ₽','cost_limit',k.cost_limit,{type:'number',min:0.01,step:0.01,placeholder:'Не определён'})}</div>`,{form:'kpi-plan',actions:formActions(),context:{id:k.id,version:k.version},eyebrow:'Черновик показателя'});}
function kpiFact(id){const k=byId('kpis',id);if(!k)return;modal('Фактический результат',`<div class="muted-block">${esc(DIRECTIONS[k.direction])} · ${esc(periodName(k.period))}<br>Учитывайте уникальные сделки с КП и расходы по согласованному составу, до начисления бонуса.</div><div class="form-grid">${field('Учтённые сделки с КП','actual_quotes',k.actual_quotes,{type:'number',required:true,min:0,step:1})}${field('Расходы на привлечение, ₽','actual_cost',k.actual_cost,{type:'number',required:true,min:0,step:0.01})}<div class="field full"><label class="checkbox-label"><input type="checkbox" name="quality_confirmed" ${k.quality_confirmed?'checked':''}><span>КП соответствуют согласованным требованиям: конкретное предложение передано клиенту, подтверждение сохранено, дубли исключены.</span></label></div></div>`,{form:'kpi-fact',actions:formActions('Сохранить факт','После изменения данные потребуют подтверждения руководителем.'),context:{id:k.id,version:k.version},eyebrow:'Отчёт по показателю'});}
function newInvite(){
  if(browserMode()){
    modal('Новый ответственный',`<div class="form-grid">${field('Имя и фамилия','name','',{required:true,full:true,maxlength:120})}${field('Должность','position','',{full:true,maxlength:300,placeholder:'Необязательно'})}${field('Рабочая почта','email','',{type:'email',required:!localMode(),full:true,placeholder:'Необязательно'})}</div><div class="muted-block">Для назначения планов. Доступ сотруднику не выдаётся.</div>`,{form:'invite',actions:formActions('Добавить'),eyebrow:''});return;
  }
  modal('Пригласить сотрудника',`<div class="form-grid">${field('Имя и фамилия','name','',{required:true,full:true,maxlength:120})}${field('Рабочая почта','email','',{type:'email',required:true,full:true})}</div><div class="muted-block">Будет создана одноразовая ссылка. Передайте её сотруднику удобным способом. Приложение само не отправляет письма.</div>`,{form:'invite',actions:formActions('Создать приглашение'),eyebrow:'Личный доступ'});
}
function showInvite(result){
  if(browserMode()){
    modal('Ответственный добавлен','<p class="detail-description">Теперь ему можно назначить план и задачи.</p>',{actions:button('Готово','close-modal','','primary'),eyebrow:''});return;
  }
  let url;try{url=new URL(result.invite_url,location.origin).href;}catch{url=result.invite_url;}
  modal('Приглашение готово',`<p class="detail-description">Передайте ссылку сотруднику. По ней он задаст пароль и откроет свой кабинет.</p><div class="invite-link-box"><input id="invite-url" aria-label="Ссылка приглашения" value="${esc(url)}" readonly>${button('Копировать','copy-invite','','primary','copy')}</div><div id="copy-feedback" class="copy-feedback" role="status"></div><p class="text-small muted">Действует до ${dateTime(result.expires_at)}. После использования ссылка перестанет работать.</p>`,{actions:button('Готово','close-modal','','secondary'),eyebrow:'Одноразовая ссылка'});
}

function confirmation(title,description,action,id,label='Подтвердить',type='primary'){modal(title,`<p class="detail-description">${esc(description)}</p>`,{actions:`${button('Отмена','close-modal','','quiet')}${button(label,action,id,type)}`});}

async function mutate(path,body,success,{method='POST',after=null}={}){
  if(state.busy)return;state.busy=true;
  const dialog=$('#dialog');if(dialog)$$('button',dialog).forEach(b=>b.disabled=true);
  try{const result=await api(path,{method,body});await loadData();closeModal();toast(success);if(after)after(result);return result;}
  catch(error){if(error.status===401){closeModal();state.user=null;authPage(null,'Сессия завершилась. Войдите снова.');}else if(dialog?.open){let box=$('.form-error',dialog);if(!box){box=document.createElement('div');box.className='form-error';$('.modal-content',dialog)?.prepend(box);}box.textContent=error.message;}else toast(error.message,true);}
  finally{state.busy=false;if(dialog?.isConnected)$$('button',dialog).forEach(b=>b.disabled=false);}
}
document.addEventListener('click',async event=>{
  const el=event.target.closest('[data-action]');if(!el)return;const a=el.dataset.action,id=el.dataset.id;
  $$('.storage-menu[open]').forEach(menu=>menu.open=false);
  if(browserMode()){
    if(a==='local-about')return storageAbout();
    if(a==='local-export')return exportLocal();
    if(a==='local-export-legacy')return exportLocal(true);
    if(a==='local-import')return importLocal();
    if(a==='person-detail')return personDetail(id);
    if(a==='local-user-tasks'){
      closeModal();state.filters.assignee=String(id);state.filters.taskStatus='all';state.filters.taskPeriod='all';
      if(location.hash==='#tasks')renderApp();else location.hash='tasks';return;
    }
  }
  if(browserMode()&&a==='confirm-local-import'){
    try{await browserApi().importData(state.modalContext.localImport);
      state.filters={taskStatus:'all',taskPeriod:'all',assignee:'all',direction:'all',planStatus:'all'};
      closeModal();await loadData();toast('Копия загружена');
    }catch(error){toast(error.message,true);}return;
  }
  if(localMode()&&a==='confirm-people-import'){
    if(!state.modalContext.peopleImport||!state.modalContext.peoplePreview?.can_import)return;
    return mutate('/assignees/import',state.modalContext.peopleImport,'Ответственные добавлены');
  }
  if(a==='close-modal'){closeModal();return;}
  if(a==='cloud-refresh'){await window.COO_CLOUD_WORKSPACE?.refresh();return;}
  if(a==='cloud-task-detail'){cloudTaskDetail(id);return;}
  if(a==='toggle-menu'||a==='close-menu'){
    setMenu(a==='toggle-menu'&&!document.body.classList.contains('menu-open'));return;
  }
  if(a==='retry'){init();return;}if(a==='go-tasks'){location.hash='tasks';return;}
  if(a==='filter-plan'){state.filters.planStatus=el.dataset.value;renderApp();return;}if(a==='filter-period'){state.filters.taskPeriod=el.dataset.value;renderApp();return;}
  if(a==='new-goal')return goalForm();if(a==='edit-goal')return goalForm(id);if(a==='new-plan')return newPlan();if(a==='plan-detail')return planDetail(id);if(a==='new-task')return newTask(id);if(a==='revise-plan')return revisePlan(id);
  if(a==='task-detail')return taskDetail(id);if(a==='report-task')return reportTask(id);if(a==='review-task')return reviewTask(id);if(a==='new-kpi')return newKpi();if(a==='edit-kpi-plan')return kpiPlan(id);if(a==='kpi-fact')return kpiFact(id);if(a==='new-invite')return newInvite();
  if(a==='add-revision-task'){const container=$('#revision-tasks');const i=Date.now();container.insertAdjacentHTML('beforeend',revisionTask({},i));$$('.task-counter',container).forEach((n,j)=>n.textContent=j+1);container.lastElementChild.querySelector('input')?.focus();return;}
  if(a==='remove-revision-task'){el.closest('.revision-task')?.remove();$$('.task-counter',$('#revision-tasks')).forEach((n,j)=>n.textContent=j+1);return;}
  if(a==='copy-invite'){const input=$('#invite-url');try{await navigator.clipboard.writeText(input.value);$('#copy-feedback').textContent='Ссылка скопирована';}catch{input.select();$('#copy-feedback').textContent='Ссылка выделена. Скопируйте её вручную.';}return;}
  if(a==='logout'){try{await api('/auth/logout',{method:'POST',body:{}});closeModal();state.user=null;state.csrf='';state.data=null;authPage();}catch(error){toast(error.message,true);}return;}
  if(a==='start-task'){const t=byId('tasks',id);return mutate(`/tasks/${id}/start`,{version:t.version},'Задача взята в работу',{after:()=>taskDetail(id)});}
  if(a==='approve-plan'){const p=byId('plans',id);return confirmation(pendingTasks(p)?'Утвердить новую версию?':'Утвердить план?',pendingTasks(p)?'Предложенные задачи и сроки станут действующими. Решение сохранится в истории.':'План станет действующим. Можно будет фиксировать и принимать результаты. Изменения после утверждения оформляются новой версией.','confirm-approve-plan',id,'Утвердить');}
  if(a==='confirm-approve-plan'){const p=byId('plans',id);return mutate(`/plans/${id}/approve`,{revision:p.revision},'План утверждён',{after:()=>planDetail(id)});}
  if(a==='close-plan')return confirmation('Закрыть план?','План можно закрыть после приёмки всех задач. После закрытия редактирование будет недоступно.','confirm-close-plan',id,'Закрыть план');
  if(a==='confirm-close-plan'){const p=byId('plans',id);return mutate(`/plans/${id}/close`,{revision:p.revision},'План закрыт',{after:()=>planDetail(id)});}
  if(a==='approve-kpi')return confirmation('Утвердить план КП?','Количество КП и ориентир стоимости будут зафиксированы. В первой версии приложения изменение утверждённого норматива недоступно.','confirm-approve-kpi',id,'Утвердить');
  if(a==='confirm-approve-kpi'){const k=byId('kpis',id);return mutate(`/kpis/${id}/approve`,{version:k.version},'План показателя утверждён');}
  if(a==='verify-kpi')return confirmation('Подтвердить фактические данные?','Подтвердите количество уникальных сделок с КП, состав расходов и соблюдение требований к качеству.','confirm-verify-kpi',id,'Подтвердить');
  if(a==='confirm-verify-kpi'){const k=byId('kpis',id);return mutate(`/kpis/${id}/verify`,{version:k.version},'Фактические данные подтверждены');}
  if(a==='close-kpi')return confirmation('Закрыть месяц?','Месяц можно закрыть после завершения периода и подтверждения факта. Итог будет зафиксирован; изменение данных после закрытия недоступно.','confirm-close-kpi',id,'Закрыть месяц');
  if(a==='confirm-close-kpi'){const k=byId('kpis',id);return mutate(`/kpis/${id}/close`,{version:k.version},'Итоги месяца зафиксированы');}
  if(a==='disable-user')return confirmation(browserMode()?'Убрать сотрудника из активных?':'Отключить доступ сотрудника?',browserMode()?`${userName(id)} останется в истории, но назначать новые планы ему будет нельзя. Текущие задачи, отчёты и результаты сохранятся.`:`${userName(id)} больше не сможет войти в пространство. Задачи, отчёты и история сохранятся.`,'confirm-disable-user',id,browserMode()?'Убрать из активных':'Отключить доступ','danger');
  if(a==='confirm-disable-user')return mutate(`/users/${id}/disable`,{},browserMode()?'Сотрудник убран из активных':'Доступ сотрудника отключён');
});
document.addEventListener('change',async event=>{
  if(browserMode()&&event.target.matches?.('[data-local-user]')){
    state.filters.assignee=event.target.value;renderApp();return;
  }
  const el=event.target;if(el.dataset.filter){state.filters[el.dataset.filter]=el.value;renderApp();}
  if(el.name==='direction'&&el.closest('[data-form="new-kpi"]')){const cost=$('[name="cost_limit"]',el.form);if(cost)cost.value='3500';}
  if(el.name==='plan_id'&&el.closest('[data-form="task"]')){const p=byId('plans',el.value);if(p)$('[name="due_date"]',el.form).value=p.period_end;}
});
document.addEventListener('submit',async event=>{
  const form=event.target.closest('form[data-form]');if(!form)return;event.preventDefault();if(state.busy)return;
  const kind=form.dataset.form,f=Object.fromEntries(new FormData(form)),ctx={...state.modalContext};
  const err=$('.form-error',form);if(err)err.textContent='';
  if(f.period_start&&f.period_end&&f.period_start>f.period_end){errorInForm(form,'Конец периода должен быть не раньше начала.');return;}
  if(kind==='review'&&event.submitter?.value==='returned'&&!f.comment.trim()){errorInForm(form,'Для возврата укажите, что нужно доработать.');return;}
  if(f.evidence_url&&!safeURL(f.evidence_url)){errorInForm(form,'Укажите ссылку https:// или http:// без логина и пароля.');return;}
  if(kind==='kpi-fact'&&(f.actual_quotes==null||f.actual_quotes.trim()===''||f.actual_cost==null||f.actual_cost.trim()==='')){errorInForm(form,'Укажите фактическое количество КП и расходы. Если результата нет, введите 0.');return;}
  state.busy=true;setBusy(form,true);
  try{
    let result,after=null,message='Изменения сохранены';
    if(kind==='login'||kind==='accept-invite'){
      result=await api(kind==='login'?'/auth/login':'/auth/accept-invite',{method:'POST',body:kind==='login'?{email:f.email.trim(),password:f.password}:{token:state.inviteToken,password:f.password}});
      state.user=result.user;state.csrf=result.csrf_token;if(kind==='accept-invite'){state.inviteToken=null;history.replaceState(null,'','/my#tasks');}
      await loadData();return;
    }
    if(kind==='goal'){const body={...f,baseline:blankNumber(f.baseline),target:blankNumber(f.target),...(ctx.id?{version:ctx.version}:{})};result=await api(ctx.id?`/goals/${ctx.id}`:'/goals',{method:ctx.id?'PUT':'POST',body});message='Обязательство сохранено';}
    else if(kind==='plan'){result=await api('/plans',{method:'POST',body:{...f,assignee_id:Number(f.assignee_id),goal_id:f.goal_id?Number(f.goal_id):null}});message='Черновик плана создан';after=()=>planDetail(result.id);}
    else if(kind==='task'){result=await api('/tasks',{method:'POST',body:{...f,plan_id:Number(f.plan_id)}});message='Задача добавлена в план';after=()=>planDetail(f.plan_id);}
    else if(kind==='revise-plan'){
      const tasks=$$('.revision-task',form).map(row=>{const inputs=$$('input,textarea,select',row);return {...(row.dataset.taskId?{id:Number(row.dataset.taskId)}:{}),title:inputs.find(x=>x.name.startsWith('revision_title_')).value,expected_result:inputs.find(x=>x.name.startsWith('revision_result_')).value,due_date:inputs.find(x=>x.name.startsWith('revision_due_')).value,priority:inputs.find(x=>x.name.startsWith('revision_priority_')).value};});
      if(!tasks.length)throw new Error('В плане должна быть хотя бы одна задача.');
      result=await api(`/plans/${ctx.id}/revise`,{method:'POST',body:{revision:ctx.revision,title:f.title,period_start:f.period_start,period_end:f.period_end,change_reason:f.change_reason,tasks}});message='Предложение новой версии сохранено';after=()=>planDetail(ctx.id);
    }
    else if(kind==='report'){result=await api(`/tasks/${ctx.id}/report`,{method:'POST',body:{version:ctx.version,text:f.text,evidence_url:f.evidence_url||''}});message='Результат отправлен на проверку';}
    else if(kind==='review'){result=await api(`/reports/${ctx.id}/review`,{method:'POST',body:{decision:event.submitter?.value||'accepted',comment:f.comment,task_version:ctx.taskVersion}});message=event.submitter?.value==='returned'?'Результат возвращён на доработку':'Результат принят';}
    else if(kind==='new-kpi'){result=await api('/kpis',{method:'POST',body:{assignee_id:Number(f.assignee_id),direction:f.direction,period:f.period,planned_quotes:blankNumber(f.planned_quotes),cost_limit:blankNumber(f.cost_limit)}});message='Показатель создан';}
    else if(kind==='kpi-plan'){result=await api(`/kpis/${ctx.id}/plan`,{method:'PUT',body:{version:ctx.version,planned_quotes:blankNumber(f.planned_quotes),cost_limit:blankNumber(f.cost_limit)}});message='Черновик показателя сохранён';}
    else if(kind==='kpi-fact'){result=await api(`/kpis/${ctx.id}/fact`,{method:'POST',body:{version:ctx.version,actual_quotes:Number(f.actual_quotes),actual_cost:Number(f.actual_cost),quality_confirmed:f.quality_confirmed==='on'}});message='Факт сохранён и ожидает подтверждения';}
    else if(kind==='invite'){result=await api('/invites',{method:'POST',body:{name:f.name.trim(),email:(f.email||'').trim(),...(browserMode()?{position:(f.position||'').trim()}: {})}});message=browserMode()?'Ответственный добавлен':'Приглашение создано';after=()=>showInvite(result);}
    await loadData();closeModal();toast(message);if(after)after();
  }catch(error){if(error.status===401&&kind!=='login'&&kind!=='accept-invite'){closeModal();authPage(null,'Сессия завершилась. Войдите снова.');}else errorInForm(form,error.message);}
  finally{state.busy=false;if(form.isConnected)setBusy(form,false);}
});
document.addEventListener('click',event=>{
  if(event.target.closest('.nav-link,.mobile-nav a'))setMenu(false);
  if(!event.target.closest('.storage-menu'))$$('.storage-menu[open]').forEach(menu=>menu.open=false);
  if(!event.target.closest('.page-help'))$$('.page-help[open]').forEach(help=>help.open=false);
});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){setMenu(false);$$('.storage-menu[open],.page-help[open]').forEach(menu=>menu.open=false);}});
window.addEventListener('hashchange',async()=>{if(state.user&&state.data){closeModal();setMenu(false);if(localMode()&&String(location.hash).startsWith('#workspace=')&&window.COO_CLOUD_WORKSPACE){await window.COO_CLOUD_WORKSPACE.initialize({onChange:()=>renderApp()});return;}if(await openPeopleImport(location.hash))return;renderApp();window.scrollTo(0,0);}});
init();
