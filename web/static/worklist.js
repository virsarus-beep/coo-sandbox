/* Compact, server-paged worklist. No local task store. */
(function (root) {
  'use strict';
  const labels = {
    active:'Активные', assigned:'Новые', opened:'Открытые', in_progress:'В работе', submitted:'На проверке',
    overdue:'Просрочены', today:'На дату', control:'Контроль', done:'Выполнены', archived:'Архив', all:'Все'
  };
  const names = {assigned:'Новая', opened:'Открыта', in_progress:'В работе', submitted:'На проверке', done:'Выполнена', archived:'В архиве'};
  const sorts = {due:'Срок и контроль', title:'Название задачи', person:'Исполнитель', status:'Статус', progress:'Готовность, %', updated:'Дата изменения', new:'Дата создания'};
  const orders = {asc:'По возрастанию',desc:'По убыванию'};
  const sortHeaders = [['title','Задача'],['person','Исполнитель'],['status','Статус'],['due','Срок и контроль'],['progress','Готово']];
  const paths = {
    plus:'M12 5v14M5 12h14', search:'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2.5 5.5L22 22',
    filter:'M3 6h4m4 0h10M3 18h10m4 0h4M7 3v6m10 6v6', next:'m9 6 6 6-6 6', prev:'m15 6-6 6 6 6',
    link:'m9 15 6-6m-4-1 3-3a4.25 4.25 0 1 1 6 6l-3 3m-4 2-3 3a4.25 4.25 0 1 1-6-6l3-3',
    check:'m5 12 4 4L19 6', refresh:'M20 5v5h-5m5 0a8 8 0 1 0-.5 6',
    x:'m6 6 12 12M18 6 6 18', eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 0-6 0 3 3 0 1 0 6 0Z',
    copy:'M9 9h11v12H9zM5 16H3V3h11v2', send:'M4 13v7h16v-7M12 15V2m-5 5 5-5 5 5',
    down:'m6 9 6 6 6-6', edit:'m4 16 12-12 4 4L8 20H4zM14 6l4 4'
  };
  const icon = key => `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
  const esc = text => String(text ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date = value => value ? String(value).slice(0,10).split('-').reverse().join('.') : '';
  const dueLabel = t => t?.due_label || date(t?.due_date);
  const precision = t => t?.due_precision || 'day';
  const periodModes={day:'Дата',month:'Месяц',quarter:'Квартал',half:'Полугодие',year:'Год',none:'Без срока'};
  const monthNames=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  function periodEnd(mode,year,index){
    const y=Number(year),i=Number(index),months={month:1,quarter:3,half:6,year:12};
    const step=months[mode];
    if(!step||!Number.isInteger(y)||y<1900||y>9900||!Number.isInteger(i)||i<1||i>12/step)return '';
    return new Date(Date.UTC(y,i*step,0)).toISOString().slice(0,10);
  }
  function periodIndex(mode,d){
    const month=Number(d?.slice(5,7))||1;
    return mode==='quarter'?Math.ceil(month/3):mode==='half'?Math.ceil(month/6):mode==='year'?1:month;
  }
  const periodOptions = mode => mode==='month'?monthNames.map((x,i)=>[i+1,x]):mode==='quarter'?['I','II','III','IV'].map((x,i)=>[i+1,x+' квартал']):mode==='half'?[[1,'I полугодие'],[2,'II полугодие']]:[[1,'Год']];
  const controlTime = t => /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(t?.followup_time||'')?t.followup_time:'09:00';
  const controlDate = t => t.followup_date?date(t.followup_date)+', '+controlTime(t):'';
  const stamp = value => value ? new Date(value).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}) : '';
  const formatNum = n => Number(n||0).toLocaleString('ru-RU');
  const inactive = task => ['done','archived'].includes(task.status);
  const closed = task => inactive(task) || task.status === 'submitted';
  const personal = task => task.assignee_display === 'Я';
  const initial = () => ({filter:'active',plan_id:null,assignee:null,q:'',from:null,to:null,sort:'due',order:'asc',page:1,limit:25});
  let state = initial(), requestNo = 0, searchTimer, lastCategory='active';
  function filter(status,planId) {
    clearTimeout(searchTimer);
    state = {...initial(),sort:state.sort,order:state.order,filter:status==='review'?'submitted':Object.hasOwn(labels,status)?status:'active',plan_id:planId||null};
    lastCategory=quick(state.filter)?'active':state.filter;
    ++requestNo;
  }
  function options(entries,selected) {
    return entries.map(([value,label])=>`<option value="${esc(value)}"${String(value)===String(selected||'')?' selected':''}>${esc(label)}</option>`).join('');
  }
  function assignees(ctx,existing) {
    return [...new Set(['Я', ...(ctx.workspace.people||[]).map(p=>p.name), ...(ctx.workspace.assignees||[]), existing].filter(Boolean))];
  }
  function plans(ctx,current) {
    const rows = (ctx.workspace.planning||[]).filter(p=>p.kind==='plan').map(p=>[p.id,p.title]);
    if (current && !rows.some(([id])=>id===current)) rows.push([current,'Связанный план']);
    return rows;
  }
  const quick = id => id==='today'||id==='control';
  function categories(counts,today) {
    return Object.entries(labels).map(([id,label])=>({
      id, label:id==='today'?'Сегодня · '+date(today):id==='all'?'Все без архива':label,
      count:counts?.[id],danger:id==='overdue'&&counts?.overdue>0
    }));
  }
  function views() {
    const current=state.filter;
    return `<button type="button" class="view-picker" aria-haspopup="dialog" aria-pressed="${!quick(current)}" data-choose>${labels[lastCategory]}</button>
      <button type="button" class="btn wl-quick" data-filter="today" aria-pressed="${current==='today'}">Сегодня</button>
      <button type="button" class="btn wl-quick" data-filter="control" aria-pressed="${current==='control'}">Контроль</button>`;
  }
  function filterButton() {
    const n=[state.plan_id,state.assignee,state.from||state.to,state.sort!=='due'||state.order!=='asc'].filter(Boolean).length;
    return `${icon('filter')}<span>Фильтры</span>${n?`<b>${n}</b>`:''}`;
  }
  function preferences(ctx,apply) {
    const originalSort=state.sort,originalOrder=state.order;
    const box=ctx.modal('Фильтры и сортировка',`<form class="wl-box wl-filters">
      <label class="wl-f">Исполнитель<select name="assignee">${options([['','Все сотрудники'],...assignees(ctx,state.assignee).map(name=>[name,name])],state.assignee)}</select></label>
      <label class="wl-f">План<select name="plan_id">${options([['','Все планы'],...plans(ctx,state.plan_id)],state.plan_id)}</select></label>
      <fieldset><legend>Срок выполнения или дата контроля</legend>
        <div><label class="wl-f">С<input type="date" name="from" value="${esc(state.from)}"></label>
        <label class="wl-f">По<input type="date" name="to" value="${esc(state.to)}"></label></div>
      </fieldset>
      <fieldset><legend>Сортировка</legend>
        <div><label class="wl-f">По полю<select name="sort">${options(Object.entries(sorts), state.sort)}</select></label>
        <label class="wl-f">Порядок<select name="order">${options(Object.entries(orders), state.order)}</select></label></div>
      </fieldset>
      <p class="err" role="alert"></p>
      <div class="wl-filter-actions"><button type="button" class="btn" data-clear>Сбросить</button>
      <button type="submit" class="btn primary">Применить</button></div>
    </form>`);
    const form=box.querySelector('form');
    form.onsubmit=e=>{
      e.preventDefault();
      const f=Object.fromEntries(new FormData(form));
      if(f.from&&f.to&&f.from>f.to){
        form.querySelector('.err').textContent='Начальная дата позже конечной. Проверьте период.';
        return;
      }
      apply({plan_id:f.plan_id||null,assignee:f.assignee||null,from:f.from||null,to:f.to||null,...(f.sort!==originalSort||f.order!==originalOrder?{sort:f.sort,order:f.order}:{})});
    };
    form.querySelector('[data-clear]').onclick=()=>apply({plan_id:null,assignee:null,from:null,to:null});
  }
  // A link opening is a separate, automatically recorded stage, not the start of work.
  const displayStatus = t => t.status==='assigned'&&t.assignee_display!=='Я'&&(t.display_status==='opened'||t.first_opened_at)?'opened':t.status;
  function chip(t) { const status=displayStatus(t);return `<span class="wl-chip wl-${esc(status)}">${esc(names[status]||'Неизвестно')}</span>`; }
  function row(t,today) {
    const late=!closed(t)&&t.due_date&&t.due_date<today;
    const due=dueLabel(t);
    const watch=!closed(t)?controlDate(t):'';
    const n=t.progress||{completed:0,total:0}, share=!personal(t)&&!inactive(t);
    const title = esc(t.title), id=esc(t.id);
    return `<div class="wl-row${late?' wl-late':''}" data-id="${id}">
      <button type="button" class="wl-read" data-open aria-label="Открыть задачу «${title}»">
        <span class="wl-title" title="${title}">${title}</span>
        <span class="wl-person">${esc(t.assignee_display)}</span>${chip(t)}
        <span class="wl-date"><span>${due? (late?'Просрочено · ':'')+esc(due):watch?'Контроль '+esc(watch):'Без срока'}</span>${due&&watch?`<small>Контроль ${esc(watch)}</small>`:''}</span>
        <span class="wl-progress"><span>${formatNum(n.completed)} / ${formatNum(n.total)}</span><progress max="${Math.max(1,n.total)}" value="${Number(n.completed)}"></progress></span>
      </button>
      ${share?`<button type="button" class="wl-icon wl-share" data-share title="Ссылка и предпросмотр" aria-label="Поделиться задачей · ${esc(t.assignee_display)} · ${title}">${icon('link')}<span>Поделиться</span></button>`:`<button type="button" data-open class="wl-icon" aria-label="Подробности · ${title}">${icon('next')}</button>`}
    </div>`;
  }
  function sortHeader([key,label]) {
    const active=state.sort===key;
    const hint=active?orders[state.order]:'Сортировать по возрастанию';
    return `<button type="button" class="wl-sort" data-sort="${key}" aria-pressed="${active}" aria-label="${esc(label+': '+hint)}" title="${esc(hint)}"><span>${label}</span><svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${active?(state.order==='asc'?'m4 10 4-4 4 4':'m4 6 4 4 4-4'):'m5 5 3-3 3 3m-6 6 3 3 3-3'}"/></svg></button>`;
  }
  function pageHtml(ctx,data) {
    if (!data.total) return `<div class="wl-empty"><strong>Таких задач пока нет</strong><button class="btn" data-reset>Сбросить фильтры</button></div>`;
    const pages = Math.ceil(data.total/state.limit), start=(state.page-1)*state.limit;
    return `<div class="wl-table">
      <div class="wl-head">${sortHeaders.map(sortHeader).join('')}</div>
      ${data.rows.map(t=>row(t,ctx.today)).join('')}
      <div class="wl-page"><span>${formatNum(start+1)}–${formatNum(start+data.rows.length)} из ${formatNum(data.total)}</span>
        ${pages>1?`<button class="wl-icon" data-page="-1" aria-label="Предыдущая страница" ${state.page===1?'disabled':''}>${icon('prev')}</button>
        <label><input aria-label="Перейти на страницу" type="number" min="1" max="${pages}" value="${state.page}" data-jump> / ${formatNum(pages)}</label>
        <button class="wl-icon" data-page="1" aria-label="Следующая страница" ${state.page>=pages?'disabled':''}>${icon('next')}</button>`:''}
      </div></div>`;
  }
  let pageCache=new WeakMap();
  function clearCache(){pageCache=new WeakMap();clearTimeout(searchTimer);state=initial();lastCategory='active';++requestNo;}
  function render(ctx) {
    clearTimeout(searchTimer);
    ctx.el.innerHTML=`<section class="wl">
      <div class="wl-toolbar">
        <div class="wl-actions">
          <label class="wl-search">${icon('search')}<input type="search" autocomplete="off" placeholder="Поиск задач" aria-label="Поиск задач" maxlength="160" value="${esc(state.q)}"></label>
          <button type="button" class="btn wl-filter" data-toggle aria-haspopup="dialog">${filterButton()}</button>
        </div>
        <div class="wl-tabs" role="group" aria-label="Статус и сроки">${views()}</div>
      </div>
      <div class="wl-results" aria-live="polite"></div></section>`;
    const panel=ctx.el.querySelector('.wl'), results=panel.querySelector('.wl-results'), tabs=panel.querySelector('.wl-tabs');
    let counts;
    function setView(next) {
      if(!panel.isConnected||!Object.hasOwn(labels,next))return;
      if(!quick(next))lastCategory=next;
      state.filter=next;state.page=1;
      tabs.innerHTML=views();
      tabs.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
      refresh();
    }
    let rendered='',shownQuery='',pending=false,sortSaving=false;
    const query=()=>JSON.stringify([ctx.today,{...state,q:state.q.trim()}]);
    const lastPage=pageCache.get(ctx);
    if(lastPage?.query===query()){
      counts=lastPage.data.counts;rendered=lastPage.rendered;shownQuery=lastPage.query;
      results.innerHTML=pageHtml(ctx,lastPage.data);
    }
    ctx.refreshTasks=(force=false)=>panel.isConnected&&!sortSaving&&(force||!pending&&!(ctx.taskEditing||ctx.editing)?.())?refresh(false,true,force):undefined;
    async function refresh(scroll=false,background=false,force=false) {
      if(sortSaving)return;
      if(!background||force)clearTimeout(searchTimer);
      const ticket=++requestNo;pending=false;
      if (state.from && state.to && state.from>state.to) { results.setAttribute('aria-busy','false');results.innerHTML='<div class="wl-empty">Начальная дата позже конечной. Проверьте период.</div>';return; }
      pending=true;
      const wanted=query(),keep=rendered&&shownQuery===wanted;
      if(!keep){
        rendered='';shownQuery='';
        results.setAttribute('aria-busy','true');
        results.innerHTML='<div class="wl-empty">Загружаем задачи…</div>';
      }
      try {
        const data = await ctx.api('task.list',{...state,q:state.q.trim(),use_saved_sort:true},10000);
        if(ticket!==requestNo||!panel.isConnected)return;
        if(!Array.isArray(data.rows)||!Number.isInteger(data.total))throw Error('Не удалось получить список задач.');
        // A different device may have changed the preference. Only the server is authoritative.
        const changed=Object.hasOwn(sorts,data.sort)&&Object.hasOwn(orders,data.order)&&(state.sort!==data.sort||state.order!==data.order);
        if(changed){
          state.sort=data.sort;state.order=data.order;
          panel.querySelector('[data-toggle]').innerHTML=filterButton();
          if(state.page!==1){state.page=1;return refresh(scroll,background);}
        }
        const pages=Math.max(1,Math.ceil(data.total/state.limit));
        if(state.page>pages){state.page=pages;return refresh(scroll,background);}
        const key=JSON.stringify([ctx.today,state.page,state.filter,data]);
        ctx.taskListReceived?.();
        if(rendered===key&&keep)return;
        rendered=key;shownQuery=query();
        counts=data.counts;pageCache.set(ctx,{query:shownQuery,rendered:key,data});
        results.innerHTML=pageHtml(ctx,data);
        if(scroll)panel.scrollIntoView({block:'start'});
      } catch(error) {
        if(ticket!==requestNo||!panel.isConnected)return;
        ctx.taskListFailed?.(error);
        if(!keep)results.innerHTML=`<div class="wl-empty">${esc(error.message)}<button class="btn" data-reload>Повторить</button></div>`;
      } finally { if(ticket===requestNo){pending=false;results.setAttribute('aria-busy','false');} }
    }
    async function applySort(sort,order){
      if(sortSaving||!Object.hasOwn(sorts,sort)||!Object.hasOwn(orders,order))return;
      if(state.sort===sort&&state.order===order)return refresh();
      clearTimeout(searchTimer);++requestNo;sortSaving=true;
      panel.inert=true;panel.setAttribute('aria-busy','true');
      try{
        const saved=await ctx.api('task.sort',{sort,order},10000);
        if(!panel.isConnected)return;
        if(saved.sort!==sort||saved.order!==order)throw Error('Сортировка не подтверждена сервером.');
        state.sort=sort;state.order=order;state.page=1;
      } catch(error){
        if(panel.isConnected)ctx.toast?.('Не удалось подтвердить сортировку. Проверяем сохранённый порядок.');
      } finally{
        sortSaving=false;panel.inert=false;panel.setAttribute('aria-busy','false');
        if(panel.isConnected){
          panel.querySelector('[data-toggle]').innerHTML=filterButton();
          return refresh();
        }
      }
    }
    panel.querySelector('input[type="search"]').addEventListener('input',e=>{
      state.q=e.target.value;state.page=1;++requestNo;pending=true;counts=undefined;
      clearTimeout(searchTimer);searchTimer=setTimeout(()=>{if(panel.isConnected)refresh();},250);
    });
    panel.addEventListener('change',e=>{
      if(e.target.matches('[data-jump]')){
        state.page=Math.max(1,Math.min(+e.target.max,Math.floor(+e.target.value)||1));refresh(true);
      }
    });
    panel.addEventListener('click',e=>{
      const button=e.target.closest('button');
      if(!button||button.disabled)return;
      const d=button.dataset;
      if('choose' in d){
        ctx.choose({title:'Список задач',items:categories(counts,ctx.today),selected:state.filter,onSelect:setView});
      } else if('toggle' in d){
        const openFilters=()=>preferences(ctx,settings=>{
          ctx.close();if(!panel.isConnected)return;
          const {sort,order,...filters}=settings;
          Object.assign(state,filters,{page:1});
          counts=undefined;
          button.innerHTML=filterButton();
          if(sort&&order&&(sort!==state.sort||order!==state.order))applySort(sort,order);
          else refresh();
        });
        if(ctx.withPlans)ctx.withPlans(openFilters);else openFilters();
      } else if('sort' in d) applySort(d.sort,state.sort===d.sort&&state.order==='asc'?'desc':'asc');
      else if('reload' in d) refresh();
      else if('reset' in d){filter('active');render(ctx);}
      else if('filter' in d) setView(state.filter===d.filter?lastCategory:d.filter);
      else if('page' in d){state.page+=Number(d.page);refresh(true);}
      else if('open' in d || 'share' in d)open(ctx,button.closest('[data-id]').dataset.id,null,'share' in d);
    });
    return refresh();
  }
  function modal(ctx,title,content) {
    const node=ctx.modal(title,`<div class="wl-box">${content}<div class="wl-error" role="alert" hidden></div></div>`);
    return node.querySelector('.wl-box');
  }
  function showError(box,error) {
    const banner=box.querySelector(':scope > .wl-error');
    banner.hidden=false;banner.textContent=error?.message||'Действие не подтверждено. Откройте задачу заново.';
    banner.scrollIntoView?.({block:'nearest'});
  }
  async function save(ctx,box,op,payload,next) {
    if(box.inert)return;
    const warning=box.querySelector(':scope > .wl-error');warning.hidden=true;
    box.inert=true;box.setAttribute('aria-busy','true');
    try {
      const result=await ctx.mutate('task.'+op,payload);
      if(!box.isConnected)return;
      if(next)next(result);
      else {ctx.close();ctx.toast('Задача сохранена');}
    } catch(error) {
      if(box.isConnected)showError(box,error);
      else ctx.toast(error.message);
    } finally {box.inert=false;box.removeAttribute('aria-busy');}
  }
  // The text is a local, editable draft for one recipient. No task or link is changed.
  const requestVerbs={подготовить:'Подготовь',предоставить:'Предоставь',собрать:'Собери',проверить:'Проверь',согласовать:'Согласуй',
    определить:'Определи',оценить:'Оцени',выявить:'Выяви',разработать:'Разработай',сформировать:'Сформируй',
    организовать:'Организуй',передать:'Передай',внедрить:'Внедри',обновить:'Обнови',доработать:'Доработай',
    запустить:'Запусти',изучить:'Изучи',обеспечить:'Обеспечь',уточнить:'Уточни',получить:'Получи',
    провести:'Проведи',настроить:'Настрой',создать:'Создай',рассчитать:'Рассчитай',предложить:'Предложи',
    сверить:'Сверь',проанализировать:'Проанализируй',отправить:'Отправь',
    составить:'Составь',добавить:'Добавь',установить:'Установи',закрепить:'Закрепи'};
  const compactText = value => String(value??'').replace(/\s+/g,' ').replace(/—/g,',').trim();
  const sentence = value => /[.!?…]$/u.test(value)?value:value+'.';
  function shareBody(t) {
    const name=compactText(t.assignee_display), title=compactText(t.title);
    const greeting=name?name+', добрый день!':'Добрый день!';
    if(t.status==='submitted')return `${greeting}\n\nСпасибо за результат по задаче «${title}»! Посмотрю и вернусь с обратной связью.`;
    const match=title.match(/^([А-Яа-яЁё]+)\s+(.+)$/u), verb=match&&requestVerbs[match[1].toLowerCase()];
    // Keep compound infinitives grammatical (e.g. «собрать ... и передать»).
    // Do not guess whether a nested infinitive belongs to the main request.
    const compound=match&&/(?:^|[\s,;])(?:и|или|а также)\s+[а-яё]+(?:ть(?:ся)?|ти(?:сь)?|чь)(?=[\s,;.!?]|$)/iu.test(match[2]);
    const request=verb?sentence(compound?`Прошу ${match[1].toLowerCase()} ${match[2]}`:`${verb}, пожалуйста, ${match[2]}`):`Прошу заняться задачей «${title}».`;
    const deadline=t.due_date?'Срок: '+dueLabel(t)+'.':t.followup_date?date(t.followup_date)+' согласуем дату завершения.':'Срок согласуем отдельно.';
    // Use a short, distinct result verbatim. Long descriptions and criteria stay in the card.
    const purpose=compactText(t.purpose), norm=x=>x.toLowerCase().replace(/[^а-яёa-z0-9]+/gu,' ').trim();
    const extra=purpose&&purpose.length<=130&&title.length+purpose.length<=215&&!norm(title).includes(norm(purpose))&&!norm(purpose).includes(norm(title))?'Результат: '+sentence(purpose):'';
    const instruction=(t.status==='assigned'?'Как начнёшь, нажми «Приступить». ':'')+(Number(t.progress?.total)>0?'Отмечай готовые пункты. ':'')+'По готовности добавь ссылку или комментарий и нажми «Передать результат».';
    return [greeting,[request,extra,deadline].filter(Boolean).join('\n'),instruction,'Спасибо!'].join('\n\n');
  }
  function withShareLink(body,url) {
    const text=String(body??'').trim();
    return url&&!text.split(/\s+/u).includes(url)?[text,url].filter(Boolean).join('\n\n'):text;
  }
  function shareMessage(t,url) {return withShareLink(shareBody(t),url);}
  async function copy(box,ctx,text,title,manual) {
    box.querySelector('.wl-error').hidden=true;
    manual.hidden=true;
    try {await navigator.clipboard.writeText(text);ctx.toast(title);}
    catch {
      if(!box.isConnected)return;
      manual.hidden=false;
      const field=manual.querySelector('textarea');field.value=text;field.focus();field.select();
      showError(box,Error('Текст выделен. Выбери «Копировать» в меню устройства.'));
    }
  }
  function share(ctx,t) {
    const box=modal(ctx,'Поделиться задачей',`
      <div class="wl-summary"><button class="wl-back" data-back>${icon('prev')} К задаче</button><strong>${esc(t.title)}</strong></div>
      <section data-linkarea><p class="wl-note">Получаем ссылку…</p></section>
      <details class="wl-preview">
        <summary>${icon('eye')} Что увидит сотрудник ${icon('down')}</summary>
        <p class="wl-note">Предпросмотр не отмечает ссылку открытой. Здесь можно раскрыть разделы чек-листа.</p>
        <div class="wl-employee"></div>
      </details>`);
    box.querySelector('[data-back]').onclick=()=>details(ctx,t);
    const preview=box.querySelector('.wl-employee'), previewPanel=box.querySelector('.wl-preview');
    let previewLoaded=false;
    previewPanel.addEventListener('toggle',()=>{
      if(!previewPanel.open||previewLoaded)return;
      previewLoaded=true;
      preview.textContent='Загружаем предпросмотр…';
      import('./assignment.js?v=79a7c2849da0').then(module=>{
        if(!box.isConnected)return;
        const markup=module.taskMarkup(t,{preview:true});
        preview.textContent='';
        const shadow=preview.attachShadow({mode:'open'});
        shadow.innerHTML=`<link rel="stylesheet" href="./static/assignment.css?v=318b0bee8979">
          <div class="assignment-shell">
            <header class="topbar"><img src="./static/favicon.svg?v=7aab92600f2a" alt="" width="24" height="24"><div class="brand">Плановик <span>COO</span></div><span class="connection saved">Сохранено</span></header>
            <div>${markup}</div>
            <footer class="page-footer">Чтобы вернуться к поручению, откройте эту же ссылку.</footer>
          </div>`;
      }).catch(()=>{previewLoaded=false;preview.textContent='Не удалось загрузить предпросмотр. Откройте его повторно.';});
    });
    const area=box.querySelector('[data-linkarea]');
    async function fetchLink(){
      area.innerHTML='<p class="wl-note">Получаем ссылку…</p>';
      try {
        const {url}=await ctx.api('task.link',{id:t.id,version:t.version});
        if(!box.isConnected)return;
        if(!/^https:\/\/[^\s#?]+\/assignment\.html#token=[a-f0-9]{64}$/.test(url)||![location.origin,'https://virsarus-beep.github.io'].includes(new URL(url).origin))throw Error('Ссылка на поручение недоступна.');
        area.innerHTML=`
          <label class="wl-f wl-message">Сообщение для сотрудника<textarea rows="7" data-message spellcheck="true">${esc(shareMessage(t))}</textarea></label>
          <p class="wl-note wl-message-note">Текст можно изменить. Личная ссылка добавится автоматически.</p>
          <button type="button" class="btn primary wl-stretch" data-copy-message>${icon('copy')} Копировать текст со ссылкой</button>
          <div class="wl-flex wl-share-actions"><button type="button" class="btn" data-copy-link>${icon('link')} Копировать ссылку</button>
          ${typeof navigator.share==='function'?'<button type="button" class="btn" data-send>'+icon('send')+' Отправить</button>':''}</div>
          <div data-manual-copy hidden><label class="wl-f">Текст для ручного копирования<textarea readonly rows="5" spellcheck="false"></textarea></label></div>`;
        const msg=area.querySelector('[data-message]'), manual=area.querySelector('[data-manual-copy]');
        const currentMessage=()=>withShareLink(msg.value,url);
        msg.addEventListener('input',()=>{manual.hidden=true;box.querySelector('.wl-error').hidden=true;});
        area.querySelector('[data-copy-link]').onclick=()=>copy(box,ctx,url,'Ссылка скопирована',manual);
        area.querySelector('[data-copy-message]').onclick=()=>copy(box,ctx,currentMessage(),'Текст со ссылкой скопирован',manual);
        area.querySelector('[data-send]')?.addEventListener('click',async()=>{
          try{await navigator.share({text:currentMessage()});}
          catch(error){if(error.name!=='AbortError')showError(box,Error('Выбери «Копировать текст со ссылкой» и вставь его в чат.'));}
        });
      } catch(error){
        if(!box.isConnected)return;
        area.innerHTML=`<p class="wl-error">${esc(error.message)}</p><button class="btn">Повторить</button>`;
        area.querySelector('button').onclick=fetchLink;
      }
    }
    fetchLink();
  }
  function safeLink(text) {
    try {const u=new URL(text);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null;}
    catch{return null;}
  }
  function details(ctx,t,expanded) {
    const isClosed=closed(t), review=t.status==='submitted', completed=new Set(t.completed_ids);
    const plan=ctx.workspace?.planning?.find(p=>p.id===t.plan_id);
    const proof=safeLink(t.evidence_url);
    const changes={id:t.id,version:t.version};
    const canShare=!personal(t)&&!inactive(t);
    const box=modal(ctx,'Задача',`
      <div class="wl-flex wl-meta">${chip(t)}<span>${esc(t.assignee_display)}</span>${!isClosed?`<button class="wl-back" data-edit>${icon('edit')} Изменить</button>`:''}</div>
      <h3 class="wl-detail-title">${esc(t.title)}</h3>
      ${(root.Projects?.linked(ctx.workspace||{},t.id)||[]).map(p=>`<a class="wl-back wl-plan-link" href="${root.Projects.join(p.id)}" data-pj-link>↗ Проект · ${esc(p.title)}</a>`).join('')}
      ${plan?`<button type="button" class="wl-back wl-plan-link" data-plan>↑ ${esc(plan.title)}</button>`:''}
      <div class="wl-dates">
        <div><small>Срок выполнения</small><strong>${esc(dueLabel(t)||'Согласуется')}</strong></div>
        <div><small>Контроль (МСК)</small><strong>${esc(controlDate(t)||'Не назначен')}</strong></div>
        ${!isClosed?`<button class="btn" data-dates>Срок и контроль</button>`:''}
      </div>
      ${canShare?`<div class="wl-sendline"><button class="btn primary" data-share>${icon('send')} Поделиться</button><span>${t.first_opened_at?'Ссылка открыта '+esc(stamp(t.first_opened_at))+' МСК':'Ссылку ещё не открывали'}</span></div>`:''}
      <div class="wl-caption">Ожидаемый результат</div>
      <p class="wl-copy">${esc(t.purpose)}</p>
      ${t.feedback?`<div class="wl-caption">Комментарий руководителя</div><p class="wl-copy">${esc(t.feedback)}</p>`:''}
      ${t.comment||proof||t.submitted_at?`<section class="wl-evidence"><strong>Результат</strong> ${t.submitted_at?esc(stamp(t.submitted_at))+' МСК':''}
        ${t.comment?`<p class="wl-copy">${esc(t.comment)}</p>`:''}${proof?`<a href="${esc(proof)}" rel="noopener noreferrer" target="_blank">Открыть подтверждение ↗</a>`:''}</section>`:''}
      <div class="wl-flex wl-checkhead"><strong>Чек-лист</strong><span>${completed.size} / ${t.progress.total}</span>
      ${t.sections.length>1?'<button class="wl-back" data-expand>Раскрыть все</button>':''}</div>
      <div class="wl-groups">
      ${t.sections.map((s,i)=>`<details data-section="${esc(s.id)}" ${expanded?expanded.has(s.id)?'open':'':!i?'open':''}>
        <summary><strong>${esc(s.title)}</strong><span>${s.items.filter(item=>completed.has(item.id)).length} / ${s.items.length}</span>${icon('down')}</summary>
        ${s.items.map(item=>`<label class="wl-item"><input type="checkbox" value="${esc(item.id)}" ${completed.has(item.id)?'checked':''} ${isClosed?'disabled':''}><span>${esc(item.text)}</span></label>`).join('')}
        </details>`).join('')}</div>
      <div class="wl-decision" hidden></div>
      <div class="wl-foot">
        ${!review&&t.status!=='archived'?'<button class="wl-back" data-status="archived">В архив</button>':''}
        ${review?'<button class="btn" data-status="in_progress">На доработку</button>':''}
        ${inactive(t)?'<button class="btn primary" data-status="in_progress">Вернуть в работу</button>':`
        ${t.status==='assigned'?'<button class="btn" data-status="in_progress">В работу</button>':''}
        <button class="btn primary" data-status="done">${icon('check')}${review?'Принять':'Завершить'}</button>`}
      </div>`);
    box.querySelectorAll('[data-pj-link]').forEach(x=>x.onclick=()=>ctx.close());
    box.querySelector('[data-plan]')?.addEventListener('click',()=>ctx.openEntry(plan.id));
    const ready=fn=>ctx.withPlans?ctx.withPlans(fn):fn();
    box.querySelector('[data-edit]')?.addEventListener('click',()=>ready(()=>edit(ctx,t)));
    box.querySelector('[data-dates]')?.addEventListener('click',()=>ready(()=>edit(ctx,t,null,true)));
    box.querySelector('[data-share]')?.addEventListener('click',()=>share(ctx,t));
    const groups=box.querySelector('.wl-groups');
    const toggle=box.querySelector('[data-expand]');
    function toggleLabel() {if(toggle)toggle.textContent=groups.querySelector('details:not([open])')?'Раскрыть все':'Свернуть все';}
    toggleLabel();groups.addEventListener('toggle',toggleLabel,true);
    toggle?.addEventListener('click',()=>{
      const toOpen=!!groups.querySelector('details:not([open])');
      groups.querySelectorAll('details').forEach(el=>{el.open=toOpen;});toggleLabel();
    });
    groups.addEventListener('change',async e=>{
      if(isClosed||!e.target.matches('input[type="checkbox"]'))return;
      const marked=Array.from(groups.querySelectorAll('input:checked'),el=>el.value);
      const visible=new Set(Array.from(groups.querySelectorAll('details[open]'),el=>el.dataset.section));
      const control=e.target, offset=control.getBoundingClientRect().top;
      await save(ctx,box,'progress',{...changes,completed_ids:marked},({task})=>{
        if(!task?.sections){open(ctx,t.id);return;}
        const next=details(ctx,task,visible);
        const focus=Array.from(next.querySelectorAll('.wl-item input')).find(el=>el.value===control.value);
        if(focus){
          focus.focus({preventScroll:true});
          let scroller=focus.parentElement;
          while(scroller && scroller!==document.body) {
            if(scroller.scrollHeight>scroller.clientHeight && /auto|scroll/.test(getComputedStyle(scroller).overflowY)){
              scroller.scrollTop+=focus.getBoundingClientRect().top-offset;break;
            }
            scroller=scroller.parentElement;
          }
        }
      });
      if(box.isConnected)control.checked=completed.has(control.value);
    });
    const panel=box.querySelector('.wl-decision');
    function update(status,feedback) {
      save(ctx,box,'status',{...changes,status,...(feedback?{feedback}:{})},()=>{
        ctx.close();ctx.toast(status==='done'?(review?'Результат принят':'Задача выполнена'):status==='archived'?'Задача в архиве':review?'Задача возвращена на доработку':'Задача в работе');
      });
    }
    box.querySelectorAll('[data-status]').forEach(button=>button.onclick=()=>{
      const status=button.dataset.status, revise=review&&status==='in_progress', archive=status==='archived';
      const finishAll=status==='done'&&completed.size<t.progress.total;
      if(!revise&&!archive&&!finishAll&&!review)return update(status);
      panel.hidden=false;box.querySelector('.wl-foot').hidden=true;
      panel.innerHTML=`${revise ? '<label class="wl-f">Что нужно доработать<textarea maxlength="2000" rows="3" required></textarea></label>' : archive ? 'Переместить задачу в архив? Её можно будет вернуть в работу.' : finishAll ? 'В чек-листе остались невыполненные пункты. Подтвердите, что работа выполнена полностью.' : 'Подтверждаете приёмку результата?'}
        <div class="wl-flex"><button class="btn" data-cancel>Отмена</button>
        <button class="btn primary" data-confirm>${revise?'Вернуть на доработку':archive?'В архив':finishAll?'Завершить и отметить все':'Принять результат'}</button></div>`;
      panel.querySelector('textarea')?.focus();panel.scrollIntoView({block:'nearest'});
      panel.querySelector('[data-cancel]').onclick=()=>{panel.hidden=true;box.querySelector('.wl-foot').hidden=false;};
      panel.querySelector('[data-confirm]').onclick=()=>{
        const feedback=panel.querySelector('textarea')?.value.trim();
        if(revise&&!feedback)return showError(box,Error('Напишите, что сотруднику нужно исправить.'));
        update(status,feedback);
      };
    });
    return box;
  }
  function sectionForm(s,completed,index) {
    const locked=s.items.filter(i=>completed.has(i.id)), editable=s.items.filter(i=>!completed.has(i.id));
    return `<div class="wl-section" data-index="${index}">
      <div class="wl-flex"><input type="text" aria-label="Название раздела" data-heading maxlength="200" required value="${esc(s.title)}">
        ${!locked.length?`<button type="button" class="wl-icon" data-remove aria-label="Убрать раздел" title="Убрать раздел">${icon('x')}</button>`:''}</div>
      ${locked.map(i=>`<div class="wl-locked">${icon('check')}${esc(i.text)}</div>`).join('')}
      <textarea data-items rows="${Math.max(2,Math.min(editable.length+1,7))}" aria-label="Пункты раздела" placeholder="По одному пункту на строку">${esc(editable.map(item=>item.text).join('\n'))}</textarea>
    </div>`;
  }
  function compileSections(form,t,completed) {
    const previous=t?.sections||[], seen=new Set(), sections=[];
    let count=0;
    for(const block of form.querySelectorAll('.wl-section')){
      const s=previous[Number(block.dataset.index)], old=s?.items||[];
      const title=block.querySelector('[data-heading]').value.trim();
      const lines=block.querySelector('[data-items]').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      if(!title)throw Error('Укажите название раздела чек-листа.');
      if(lines.some(x=>x.length>2000))throw Error('Сократите каждый пункт до 2 000 знаков.');
      const additions=lines.map(text=>{
        const item=old.find(i=>!completed.has(i.id)&&!seen.has(i.id)&&i.text===text);
        if(item){seen.add(item.id);return item;}
        return {id:'i'+crypto.randomUUID(),text};
      });
      const items=[];
      for (const item of old) {
        if(completed.has(item.id))items.push(item);
        else if(additions.length)items.push(additions.shift());
      }
      items.push(...additions);
      if(!items.length)throw Error('Добавьте хотя бы один пункт в раздел «'+title+'».');
      count+=items.length;
      sections.push({id:s?.id||'s'+crypto.randomUUID(),title,items});
    }
    if(!sections.length||sections.length>12)throw Error('В задаче должно быть от 1 до 12 разделов.');
    if(count>100)throw Error('В одной задаче может быть до 100 пунктов.');
    return sections;
  }
  function fromPlan(item) {
    if(!item)return {};
    const name=String(typeof item==='string'?item:item.title||'').trim();
    const result=String(item.expected_result||'').trim();
    return {title:name.slice(0,200),purpose:[name.length>200?name:'',result].filter(Boolean).join('\n'),
      sections:[{title:'Чек-лист',items:[{text:name}]}]};
  }
  function edit(ctx,t,planId,datesOnly=false,item) {
    const tracked=!!(t&&root.Projects?.linked(ctx.workspace,t.id)?.length);
    const customTime=ctx.workspace.followup_time_enabled===true||!!(t&&Object.hasOwn(t,'followup_time'));
    const periods=ctx.workspace.due_precision_enabled===true||!!(t&&Object.hasOwn(t,'due_precision'));
    const mode=t?.due_date?precision(t):t?'none':'day';
    const base=t?.due_date||ctx.today;
    const draft=fromPlan(item);
    const current=t?.assignee_display||'Я', plan=t?.plan_id||planId||null;
    const sections=t?.sections||draft.sections||[{title:'Чек-лист',items:[]}], completed=new Set(t?.completed_ids||[]);
    const locked=!!(t?.started_at||completed.size||t?.status==='in_progress');
    const box=modal(ctx,datesOnly?'Срок и контроль':t?'Изменить задачу':'Новая задача',`
      <form class="wl-form">
      ${!datesOnly?`
        <label class="wl-f">Задача<input maxlength="200" name="title" value="${esc(t?.title??draft.title)}" required placeholder="Какой результат нужен?"></label>
        <div class="wl-pair">
          <label class="wl-f">Исполнитель<select name="assignee_display" ${locked?'disabled':''}>${options(assignees(ctx,current).map(n=>[n,n]),current)}</select></label>
          <label class="wl-f">План<select name="plan_id">${options([['','Без плана'],...plans(ctx,plan)],plan)}</select></label>
        </div>
        <p data-transfer class="wl-note" hidden>После смены исполнителя прежняя ссылка перестанет работать. Передайте новую ссылку назначенному сотруднику.</p>
        <label class="wl-f">Ожидаемый результат<textarea rows="3" maxlength="4000" required name="purpose" placeholder="Что передать на проверку и как вы это оцените">${esc(t?.purpose??draft.purpose)}</textarea></label>`:`<strong>${esc(t.title)}</strong><p class="wl-note">${esc(t.assignee_display)}</p>`}
      ${periods?`<div class="wl-deadline">
        <label class="wl-f">Срок выполнения<select name="due_precision">${options(Object.entries(periodModes),mode)}</select></label>
        <label class="wl-f" data-exact ${mode==='day'?'':'hidden'}>Дата<input type="date" name="due_date" value="${esc(t?.due_date)}" aria-label="Дата выполнения"></label>
        <div class="wl-period-values" data-period ${['day','none'].includes(mode)?'hidden':''}>
          <label class="wl-f" data-index ${mode==='year'?'hidden':''}>Период<select name="period_index">${options(periodOptions(mode),periodIndex(mode,base))}</select></label>
          <label class="wl-f">Год<input type="number" inputmode="numeric" name="period_year" min="1900" max="9900" step="1" value="${esc(base.slice(0,4))}"></label>
        </div></div>`:`<label class="wl-f">Срок выполнения<input type="date" name="due_date" value="${esc(t?.due_date)}"></label>`}

      <div class="wl-pair wl-control-pair">
        <label class="wl-f">Дата контроля<input type="date" name="followup_date" value="${esc(t?.followup_date)}"></label>
        <label class="wl-f" data-control-time ${customTime&&t?.followup_date?'':'hidden'}>Время (МСК)<input type="time" name="followup_time" step="60" value="${controlTime(t)}"></label>
      </div>
      <p class="wl-note" data-control></p>
      ${t&&!t.due_date&&t.followup_date?'<button type="button" class="btn" data-use-control>Назначить срок на дату контроля</button>':''}
      ${tracked?`<div data-reason hidden><p class="wl-note">Срок отразится в графике проекта. Основание сохранится в истории.</p>
      <label class="wl-f">${t.due_date?'Кто предложил перенос':'Кто назначил срок'}<input name="initiator" maxlength="120" value="Я"></label>
      <label class="wl-f">${t.due_date?'Причина переноса':'Основание для срока'}<input name="reason" maxlength="2000" placeholder="Что изменилось"></label></div>`:''}
      ${datesOnly?'':`
        <div class="wl-flex wl-checkhead"><strong>Чек-лист</strong><span>Один пункт на строку</span></div>
        ${completed.size?'<p class="wl-note">Чтобы изменить выполненный пункт, сначала снимите отметку в карточке.</p>':''}
        <div class="wl-edit-sections">${sections.map((s,i)=>sectionForm(s,completed,i)).join('')}</div>
        <button type="button" class="wl-back" data-add>${icon('plus')} Раздел</button>`}
      <div class="wl-foot"><button type="button" class="btn" data-cancel>Отмена</button>
      <button type="submit" class="btn primary">${t?'Сохранить':'Создать задачу'}</button></div>
      </form>`);
    const form=box.querySelector('form'), f=form.elements;
    box.querySelector('[data-cancel]').onclick=()=>t?details(ctx,t):ctx.close();
    const control=box.querySelector('[data-control]'), useControl=box.querySelector('[data-use-control]');
    const timeLabel=box.querySelector('[data-control-time]');
    const explain=()=>{
      const hasControl=!!f.followup_date.value;
      timeLabel.hidden=!hasControl||!customTime;f.followup_time.required=hasControl&&customTime;f.followup_time.disabled=!hasControl||!customTime;
      const future=Date.parse(f.followup_date.value+'T'+f.followup_time.value+':00+03:00')>Date.now();
      control.textContent=hasControl?
      (future?'Напоминание '+date(f.followup_date.value)+', '+f.followup_time.value+' МСК. ':'Напоминания на прошедшее время не отправляются. ')+(!f.due_date.value?'Срок выполнения не назначен.'+(tracked?' В Ганте будет только отметка контроля.':''):'')
      : f.due_date.value?(tracked?'Срок выполнения будет виден в графике проекта.':'Срок выполнения назначен.'):'Если срок пока неизвестен, укажите дату контроля.';
      if(useControl)useControl.hidden=!!f.due_date.value||!f.followup_date.value;};
    const selectedPrecision=()=>periods&&f.due_precision.value!=='none'?f.due_precision.value:'day';
    const syncPeriod=()=>{
      if(!periods)return;
      const type=f.due_precision.value,p=['month','quarter','half','year'].includes(type);
      box.querySelector('[data-exact]').hidden=type!=='day';
      box.querySelector('[data-period]').hidden=!p;
      box.querySelector('[data-index]').hidden=type==='year';
      f.period_year.disabled=!p;f.period_year.required=p;f.period_index.disabled=!p||type==='year';
      if(type==='none')f.due_date.value='';
      else if(p)f.due_date.value=periodEnd(type,f.period_year.value,type==='year'?1:f.period_index.value);
    };
    f.due_date.onchange=()=>{
      if(tracked){
        const changed=f.due_date.value!==(t.due_date||'')||selectedPrecision()!==precision(t);
        box.querySelector('[data-reason]').hidden=!changed;
        f.initiator.required=f.reason.required=changed;
      }
      explain();
    };
    if(periods){
      f.due_precision.onchange=()=>{
        const type=f.due_precision.value;
        const previous=f.due_date.value||ctx.today;
        f.period_index.innerHTML=options(periodOptions(type),periodIndex(type,previous));
        f.period_year.value=previous.slice(0,4);
        if(type==='day'&&!f.due_date.value)f.due_date.value='';
        syncPeriod();f.due_date.onchange();
      };
      f.period_index.onchange=f.period_year.oninput=()=>{syncPeriod();f.due_date.onchange();};
      syncPeriod();
    }
    explain();
    f.followup_date.onchange=explain;
    f.followup_time.oninput=explain;
    if(useControl)useControl.onclick=()=>{
      if(!f.followup_date.value)return;
      if(periods){f.due_precision.value='day';syncPeriod();}
      f.due_date.value=f.followup_date.value;
      f.followup_date.value='';
      f.due_date.onchange();
      control.textContent='Дата контроля перенесена в срок выполнения. Нажмите «Сохранить».';
      f.due_date.focus();
    };
    if(!datesOnly){
      f.assignee_display.onchange=()=>{box.querySelector('[data-transfer]').hidden=!t||f.assignee_display.value===current;};
      const editor=box.querySelector('.wl-edit-sections');
      box.querySelector('[data-add]').onclick=()=>{
        if(editor.childElementCount>=12)return showError(box,Error('В чек-листе может быть до 12 разделов.'));
        editor.insertAdjacentHTML('beforeend',sectionForm({title:'',items:[]},completed,-1));
        editor.lastElementChild.querySelector('[data-heading]').focus();
      };
      editor.onclick=e=>{
        const target=e.target.closest('[data-remove]');if(!target)return;
        if(editor.childElementCount===1)return showError(box,Error('Оставьте хотя бы один раздел.'));
        const section=target.closest('.wl-section');
        if(!section.querySelector('textarea').value.trim()||root.confirm('Убрать раздел и его пункты из формы?'))section.remove();
      };
    }
    form.onsubmit=e=>{
      e.preventDefault();
      try{
        if(periods&&!['day','none'].includes(f.due_precision.value)&&!f.due_date.value)throw Error('Выберите корректный период выполнения.');
        const payload={...(t?{id:t.id,version:t.version}:{}),
          title:datesOnly?t.title:f.title.value.trim(),purpose:datesOnly?t.purpose:f.purpose.value.trim(),
          assignee_display:datesOnly?t.assignee_display:f.assignee_display.value,
          plan_id:datesOnly?t.plan_id||null:f.plan_id.value||null,due_date:f.due_date.value||null,followup_date:f.followup_date.value||null,
          ...(periods?{due_precision:selectedPrecision()}:{}),
          ...(customTime?{followup_time:f.followup_date.value?f.followup_time.value:controlTime(t)}:{}),
          sections:datesOnly?t.sections:compileSections(form,t,completed)};
        if(tracked&&(payload.due_date!==(t.due_date||null)||selectedPrecision()!==precision(t))){
          payload.initiator=f.initiator.value.trim();payload.reason=f.reason.value.trim();
          if(!payload.initiator||!payload.reason)throw Error('Укажите инициатора и основание изменения срока.');
        }
        if(!payload.title||!payload.purpose)throw Error('Укажите задачу и ожидаемый результат.');
        save(ctx,box,'save',payload,({task})=>{
          ctx.toast(t?'Изменения сохранены':'Задача создана');
          if(task?.sections)details(ctx,task);
          else if(task?.id)open(ctx,task.id);
          else ctx.close();
        });
      } catch(error){showError(box,error);}
    };
  }
  async function open(ctx,id,planId,sharing=false) {
    if(!id)return edit(ctx,null,planId);
    const box=modal(ctx,'Задача','<p class="wl-note">Открываем задачу…</p>');
    try{
      const {task}=await ctx.api('task.get',{id});
      if(!box.isConnected)return;
      if(!task||!Array.isArray(task.sections))throw Error('Карточка недоступна.');
      if(sharing&&!personal(task)&&!inactive(task))share(ctx,task);
      else details(ctx,task);
    } catch(error){
      if(!box.isConnected)return;
      box.querySelector('.wl-note').textContent='Не удалось открыть задачу.';
      showError(box,error);
    }
  }
  root.Worklist={render,open,filter,clearCache,newForList:ctx=>open(ctx,null,state.plan_id),create:(ctx,planId,item)=>edit(ctx,null,planId,false,item)};
  if(typeof module!=='undefined'&&module.exports)module.exports={displayStatus,periodEnd,periodIndex,dueLabel,categories,views,fromPlan,shareMessage,withShareLink,compileSections,row,pageHtml,filter,render};
})(globalThis);
