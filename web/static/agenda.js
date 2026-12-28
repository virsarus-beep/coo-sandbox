/* Moscow business calendar. Only the displayed date and view are kept in memory. */
(function (root) {
  'use strict';
  const ZONE = 'Europe/Moscow';
  const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const KIND = {event:'Встреча', control:'Контроль', deadline:'Срок'};
  const REMINDER_STATE = {scheduled:'Запланировано', pending:'Запланировано', attempting:'Отправляется',
    sent:'Отправлено', failed:'Не отправлено', unknown:'Проверьте доставку'};
  const MODES = {month:'Месяц', week:'Неделя', day:'День'};
  const paths = {
    back:'m15 6-6 6 6 6', next:'m9 6 6 6-6 6', down:'m7 10 5 5 5-5',
    add:'M12 5v14M5 12h14', date:'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4',
    drag:'M9 6h.25M15 6h.25M9 12h.25M15 12h.25M9 18h.25M15 18h.25',
    clock:'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18M12 7v5l3 2'
  };
  const ico = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+
    (name==='drag'?3:1.9)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
  const CURRENT = {date:null, mode:'month', expanded:12};
  const onlyDate = d => d.toISOString().slice(0,10);
  const atDay = day => new Date(day+'T00:00:00Z');
  const validDay = day => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(+atDay(day)) && onlyDate(atDay(day))===day;
  const plus = (day,n) => onlyDate(new Date(+atDay(day) + n*86400000));
  const weekday = day => (atDay(day).getUTCDay()+6)%7;
  const monday = day => plus(day,-weekday(day));
  const localStamp = value => new Date(new Date(value).getTime() + 10800000).toISOString();
  const dayOf = value => localStamp(value).slice(0,10);
  const hm = value => localStamp(value).slice(11,16);
  const stamp = (day,time) => new Date(day+'T'+time+':00+03:00').toISOString();
  const ru = day => day.split('-').reverse().join('.');
  const when = value => ru(dayOf(value))+', '+hm(value);
  const span = (start,end) => when(start)+'–'+(dayOf(start)===dayOf(end)?hm(end):when(end));
  const fmtDay = day => DAYS[weekday(day)]+', '+ru(day);
  function shiftMonth(day,n) {
    const first = atDay(day.slice(0,8)+'01');
    first.setUTCMonth(first.getUTCMonth()+n);
    const last = new Date(first);
    last.setUTCMonth(last.getUTCMonth()+1,0);
    first.setUTCDate(Math.min(Number(day.slice(8)),last.getUTCDate()));
    return onlyDate(first);
  }
  function select(date) {
    if(validDay(date)) { CURRENT.date=date; CURRENT.expanded=12; }
  }
  function period(day,mode) {
    if(mode==='day') return fmtDay(day);
    if(mode==='week') {
      const start=monday(day), end=plus(start,6);
      return (start.slice(0,4)===end.slice(0,4)?ru(start).slice(0,5):ru(start))+' – '+ru(end);
    }
    return MONTHS[Number(day.slice(5,7))-1]+' '+day.slice(0,4);
  }
  function gridDays(day,mode) {
    if(mode==='day') return [day];
    const first=day.slice(0,8)+'01';
    const start=monday(mode==='week'?day:first);
    const length=mode==='week'?7:Math.ceil((atDay(shiftMonth(first,1))-atDay(start))/604800000)*7;
    return Array.from({length},(_,i)=>plus(start,i));
  }
  function toRecords(workspace) {
    const rows=[];
    for(const ev of workspace.events||[]) {
      if(ev.status==='cancelled' || !Number.isFinite(Date.parse(ev.starts_at)) || !Number.isFinite(Date.parse(ev.ends_at))) continue;
      rows.push({id:ev.id,title:ev.title,kind:'event',date:dayOf(ev.starts_at),
        through:dayOf(Date.parse(ev.ends_at)-1),time:hm(ev.starts_at),ev});
    }
    const seen=new Set();
    function addTask(item,kind,date) {
      const id=item.assignment_id||item.id;
      const key=[id,date,kind].join('/');
      if(!id||!validDay(date)||seen.has(key)) return;
      seen.add(key);
      const clock=kind==='control'?(/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(item.time||'')?item.time:'09:00'):'';
      rows.push({id,date,through:date,time:clock,title:item.title,person:item.assignee_display,kind,period:kind==='deadline'&&item.due_precision&&item.due_precision!=='day'?item.due_label:null});
    }
    for(const f of workspace.followups||[]) {
      if(!['cancelled','done','accepted','closed'].includes(f.status)) addTask(f,f.kind==='deadline'?'deadline':'control',f.date);
    }
    return rows.sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time));
  }
  function visibleRecords(rows,days) {
    const buckets=new Map(days.map(d=>[d,[]]));
    const low=days[0],high=days.at(-1);
    for(const row of rows) {
      if(row.date>high || row.through<low) continue;
      if(row.date===row.through) { buckets.get(row.date)?.push(row); continue; }
      for(const day of days) if(day>=row.date && day<=row.through) buckets.get(day).push(row);
    }
    return buckets;
  }
  function periodControls(ctx,day,mode) {
    return `<div class="ag-controls">
      <div class="ag-nav">
        <button type="button" class="ag-arrow" data-ag="prev" aria-label="Назад по календарю">${ico('back')}</button>
        <label class="ag-caption"><span aria-live="polite">${period(day,mode)}</span>${ico('down')}
          <input type="date" data-ag-date aria-label="Перейти к дате" value="${day}" min="1900-01-01" max="9900-12-31">
        </label>
        <button type="button" class="ag-arrow" data-ag="next" aria-label="Вперёд по календарю">${ico('next')}</button>
      </div>
      <button type="button" class="ag-choose view-picker" data-ag="choose-mode" aria-haspopup="dialog" aria-label="Вид календаря · ${MODES[mode]}">${MODES[mode]}</button>
      <button type="button" class="ag-reset" data-ag="now" aria-label="Сегодня, ${ru(ctx.today)}" title="${ru(ctx.today)}">${ico('date')}Сегодня</button>
      <div class="ag-modes" role="group" aria-label="Период календаря">${Object.entries(MODES).map(([m,v])=>
        `<button type="button" data-ag="mode" data-value="${m}" aria-pressed="${m===mode}">${v}</button>`).join('')}</div>
      <button type="button" data-ag="new" class="btn primary ag-new">${ico('add')} Событие</button>
    </div>`;
  }
  function grid(ctx,day,mode,buckets) {
    if(mode==='day') return '';
    const e=ctx.esc;
    return `<div class="ag-grid ag-${mode}" role="group" aria-label="Дни календаря">
      ${DAYS.map(x=>`<span class="ag-weekday">${x}</span>`).join('')}
      ${Array.from(buckets,([d,rows])=>{
        const selected=d===day, today=d===ctx.today;
        const muted=mode==='month'&&d.slice(0,7)!==day.slice(0,7);
        const kinds=[...new Set(rows.map(r=>r.kind))];
        const max=mode==='month'?2:3;
        const dots=kinds.map(k=>`<i class="ag-dot ag-${k}"></i>`).join('');
        const label=fmtDay(d)+(rows.length?' · записей '+rows.length:'');
        return `<div class="ag-cell${muted?' ag-muted':''}${selected?' ag-selected':''}${today?' ag-today':''}" data-ag-drop="${d}">
          <button type="button" class="ag-pick" data-ag="day" data-value="${d}" aria-label="${label}" aria-pressed="${selected}" ${today?'aria-current="date"':''}>
            <span class="ag-number">${Number(d.slice(8))}</span><span class="ag-dots">${dots}</span>
          </button>
          <div class="ag-pills">${rows.slice(0,max).map(r=>`<button type="button" class="ag-pill ag-${r.kind}" data-ag="${r.ev?'event':'task'}" data-value="${e(r.id)}" ${r.ev?'draggable="true"':''} title="${e((r.time||KIND[r.kind])+' · '+r.title)}">${r.time?`<b>${r.time}</b> `:''}${e(r.title)}</button>`).join('')}
          ${rows.length>max?`<button type="button" data-ag="day" data-value="${d}" class="ag-count">+${rows.length-max}</button>`:''}</div>
        </div>`;
      }).join('')}
    </div>
    <div class="ag-legend">${Object.entries(KIND).map(([k,v])=>`<span><i class="ag-dot ag-${k}"></i>${v}</span>`).join('')}<span>МСК</span></div>`;
  }
  function record(ctx,row,upcoming) {
    const e=ctx.esc,{ev,id,kind,date}=row;
    const time=ev?(date===dayOf(ev.ends_at)?row.time+'–'+hm(ev.ends_at):span(ev.starts_at,ev.ends_at)):kind==='control'?row.time+' · '+KIND[kind]:row.period?'Конец периода':KIND[kind];
    const detail=ev?[ev.status==='tentative'?'Предварительно':'',ev.location].filter(Boolean).join(' · '):[row.person,row.period].filter(Boolean).join(' · ');
    return `<div class="ag-entry ag-${kind}">
      <button type="button" class="ag-line" data-ag="${ev?'event':'task'}" data-value="${e(id)}" ${ev?'draggable="true"':''}>
        <span class="ag-when">${upcoming?`<time>${ru(date)}</time>`:''}<span>${time}</span></span>
        <span class="ag-copy"><strong>${e(row.title)}</strong>${detail?`<small>${e(detail)}</small>`:''}</span>
      </button>
      ${ev?`<button type="button" data-ag="move" class="ag-grip" draggable="true" data-value="${e(id)}" aria-label="Перенести событие" title="Перетащите на дату или нажмите для переноса">${ico('drag')}</button>`:''}
    </div>`;
  }
  function hours(ctx,day,selected) {
    const start=Date.parse(stamp(day,'00:00'));
    const busy=selected.filter(r=>r.ev);
    return `<div class="ag-hours" aria-label="Занятость в течение дня">
      ${Array.from({length:24},(_,index)=>{
        const hour=start+index*3600000;
        const event=busy.find(r=>Date.parse(r.ev.starts_at)<hour+3600000 && Date.parse(r.ev.ends_at)>hour);
        const time=hm(hour);
        return `<button type="button" class="${event?'ag-booked':''}" data-ag="${event?'event':'slot'}" data-value="${event?ctx.esc(event.id):time}" title="${event?ctx.esc(event.title):'Добавить событие'}" aria-label="${time} · ${event?ctx.esc(event.title):'Добавить событие'}">${time}</button>`;
      }).join('')}
      </div><div class="ag-hour-note">Цветом отмечены часы со встречами. Выберите свободный час для нового события.</div>`;
  }
  function agenda(ctx,day,mode,rows,buckets) {
    const selected=buckets.get(day)||[], size=CURRENT.expanded;
    const upcoming=rows.filter(r=>r.date>day&&r.date>=ctx.today).slice(0,6);
    return `<div class="ag-list">
      <div class="ag-heading"><h3>${mode==='day'?'Занятость':fmtDay(day)}</h3><span>${mode==='day'?'МСК':''}</span>
        <button type="button" data-ag="new" aria-label="Добавить событие на ${ru(day)}">${ico('add')}</button></div>
      ${mode==='day'?hours(ctx,day,selected):''}
      ${selected.length?selected.slice(0,size).map(r=>record(ctx,r,false)).join(''):'<p class="ag-empty">Нет запланированных событий</p>'}
      ${selected.length>size?`<button class="ag-more" type="button" data-ag="more">Показать ещё · ${selected.length-size}</button>`:''}
      ${upcoming.length?`<h3 class="ag-later">Далее по плану</h3>${upcoming.map(r=>record(ctx,r,true)).join('')}`:''}
    </div>`;
  }
  function layout(ctx,day,mode) {
    const rows=toRecords(ctx.workspace);
    const buckets=visibleRecords(rows,gridDays(day,mode));
    return `<section class="ag" aria-label="Календарь событий и задач">
      ${periodControls(ctx,day,mode)}
      <div class="ag-body ag-view-${mode}">
        ${mode!=='day'?`<div class="ag-sheet">${grid(ctx,day,mode,buckets)}</div>`:''}
        ${agenda(ctx,day,mode,rows,buckets)}
      </div></section>`;
  }
  function findEvent(ctx,id) {
    return ctx.workspace.events.find(x=>x.id===id&&x.status!=='cancelled');
  }
  function reminderText(value) {
    return ({0:'В начале',10:'За 10 мин',30:'За 30 мин',60:'За час',1440:'За сутки'})[value]||'За '+value+' мин';
  }
  const offsets = ev => ev ? [...new Set((ev.reminders||[]).filter(r=>r.status!=='cancelled')
    .map(r=>r.minutes_before).filter(n=>Number.isInteger(n)&&n>=0&&n<=43200))] : [1440,10];
  function externalURL(link) {
    try {
      const u=new URL(link);
      return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:'';
    } catch { return ''; }
  }
  function open(ctx,id,day) {
    if(!id) return editor(ctx,null,validDay(day)?day:ctx.today);
    const ev=findEvent(ctx,id), e=ctx.esc;
    if(!ev) return ctx.toast('Событие больше недоступно');
    const url=externalURL(ev.join_url);
    const alerts=(ev.reminders||[]).filter(r=>r.status!=='cancelled');
    const box=ctx.modal('Событие',`<div class="ag-dialog">
      <h3>${e(ev.title)}</h3>
      <p class="ag-datetime">${ico('clock')} ${span(ev.starts_at,ev.ends_at)} МСК</p>
      <p class="ag-dim">${ev.status==='tentative'?'Предварительно':'Подтверждено'}${ev.location?' · '+e(ev.location):''}</p>
      ${url?`<a class="ag-join" href="${e(url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Подключиться к встрече ↗</a>`:''}
      ${ev.notes?`<p class="ag-notes">${e(ev.notes)}</p>`:''}
      ${alerts.length?`<div class="ag-reminders"><strong>Напоминания</strong>
        ${alerts.map(r=>`<div><span>${when(r.scheduled_at)} МСК</span><small>${REMINDER_STATE[r.status]||'Уточняется'}</small></div>`).join('')}</div>`:''}
      <div class="ag-actions ag-event-actions">
        <button type="button" class="btn" data-ag="move">Перенести</button>
        <button type="button" class="btn primary" data-ag="edit">Изменить</button>
        <button type="button" class="btn danger" data-ag="delete">Удалить</button>
        <button type="button" data-ag="show" class="ag-more">К дате в календаре</button>
      </div>
      </div>`);
    box.querySelector('[data-ag="delete"]').onclick=()=>removeEvent(ctx,ev);
    box.querySelector('[data-ag="move"]').onclick=()=>editor(ctx,ev,dayOf(ev.starts_at),true);
    box.querySelector('[data-ag="edit"]').onclick=()=>editor(ctx,ev,dayOf(ev.starts_at));
    box.querySelector('[data-ag="show"]').onclick=()=>{
      select(dayOf(ev.starts_at));ctx.close();
      if(location.hash==='#calendar') render(ctx);
      else location.hash='#calendar';
    };
  }
  function errors(box,text) {
    const node=box.querySelector('[data-ag-error]');
    node.textContent=text;
    if(text) node.scrollIntoView?.({block:'nearest'});
  }
  async function commit(ctx,box,action,data,eventDay) {
    // The shell can reuse its dialog host. Lock only this instance of the form.
    box=box.querySelector('.ag-dialog') || box;
    if(box.dataset.saving==='1') return;
    box.dataset.saving='1';
    const buttons=Array.from(box.querySelectorAll('.ag-actions button'));
    buttons.forEach(b=>b.disabled=true);
    const previous=CURRENT.date;
    if(eventDay) select(eventDay);
    try {
      const result=await ctx.mutate(action,data);
      if(result?.event?.starts_at && action==='event.save') select(dayOf(result.event.starts_at));
      if(box.isConnected) ctx.close();
      ctx.toast(action==='event.delete'?'Событие удалено':'Событие сохранено');
    } catch(error) {
      CURRENT.date=previous;
      const message=error.message||'Не удалось сохранить событие';
      if(box.isConnected) errors(box,message); else ctx.toast(message);
      box.dataset.saving='0';
      buttons.forEach(b=>b.disabled=false);
    }
  }
  function removeEvent(ctx,ev) {
    const box=ctx.modal('Удалить событие?',`<div class="ag-dialog">
      <h3>${ctx.esc(ev.title)}</h3>
      <p class="ag-datetime">${span(ev.starts_at,ev.ends_at)} МСК</p>
      <p class="ag-notes">Событие исчезнет из календаря. Предстоящие напоминания будут отменены.</p>
      <p data-ag-error role="alert"></p>
      <div class="ag-actions"><button type="button" data-ag="back" class="btn">Оставить</button>
      <button type="button" data-ag="remove" class="btn danger">Удалить событие</button></div></div>`);
    box.querySelector('[data-ag="back"]').onclick=()=>open(ctx,ev.id);
    box.querySelector('[data-ag="remove"]').onclick=()=>commit(ctx,box,'event.delete',{id:ev.id,version:ev.version});
  }
  function initialSlot(ev,day,now=Date.now()) {
    if(ev) {
      const delta=atDay(day)-atDay(dayOf(ev.starts_at));
      return [+new Date(ev.starts_at)+delta,+new Date(ev.ends_at)+delta];
    }
    const start=day===dayOf(now)?Math.min(Date.parse(stamp(day,'23:30')),Math.ceil((now+60000)/1800000)*1800000):Date.parse(stamp(day,'10:00'));
    return [start,start+3600000];
  }
  function editor(ctx,ev,day,moving=false,hour=null) {
    const point=hour?Date.parse(stamp(day,hour)):null;
    const e=ctx.esc, [start,end]=point==null?initialSlot(ev,day):[point,point+3600000], selected=offsets(ev);
    const choices=[...new Set([1440,60,30,10,0,...selected])].sort((a,b)=>b-a);
    const original=moving?`<p class="ag-dim">Было · ${span(ev.starts_at,ev.ends_at)} МСК</p>`:'';
    const box=ctx.modal(moving?'Перенести событие':ev?'Изменить событие':'Новое событие',
      `<form class="ag-dialog ag-editor" autocomplete="off">
      <div class="field"><label for="ag-title">Название</label>
        <input id="ag-title" name="title" type="text" required maxlength="200" value="${e(ev?.title||'')}" placeholder="О чём встреча"></div>
      ${original}
      <div class="ag-times">
        <div class="field"><label for="ag-date">Начало · МСК</label><input id="ag-date" type="date" name="fromDate" required value="${dayOf(start)}"></div>
        <div class="field"><label for="ag-time">Время</label><input id="ag-time" name="fromTime" type="time" required value="${hm(start)}"></div>
        <div class="field"><label for="ag-end">Окончание · МСК</label><input id="ag-end" name="toDate" type="date" required value="${dayOf(end)}"></div>
        <div class="field"><label for="ag-until">Время</label><input id="ag-until" name="toTime" type="time" required value="${hm(end)}"></div>
      </div>
      <p data-ag-conflict class="ag-hint" role="status"></p>
      <details class="ag-alert-options">
        <summary>Напомнить<span data-ag-offsets></span>${ico('down')}</summary>
        <div>${choices.map(n=>`<label><input type="checkbox" name="reminders" value="${n}" ${selected.includes(n)?'checked':''}><span>${reminderText(n)}</span></label>`).join('')}</div>
      </details>
      <p data-ag-preview class="ag-dim"></p>
      <div class="field"><label for="ag-status">Статус</label><select id="ag-status" name="status">
        <option value="confirmed">Подтверждено</option>
        <option value="tentative" ${ev?.status==='tentative'?'selected':''}>Предварительно</option>
      </select></div>
      <details class="ag-details"><summary>Место, ссылка и заметки${ico('down')}</summary>
      <div class="field"><label for="ag-location">Место</label><input id="ag-location" name="location" maxlength="2048" placeholder="Онлайн или адрес" value="${e(ev?.location||'')}"></div>
      <div class="field"><label for="ag-link">Ссылка на встречу</label><input id="ag-link" type="url" name="join_url" maxlength="2048" placeholder="https://" value="${e(ev?.join_url||'')}"></div>
      <div class="field"><label for="ag-notes">Заметки</label><textarea rows="3" maxlength="4000" id="ag-notes" name="notes" placeholder="Цель и ожидаемый результат">${e(ev?.notes||'')}</textarea></div>
      </details>
      <p data-ag-error role="alert"></p>
      <div class="ag-actions"><button type="button" class="btn" data-ag="cancel">Отмена</button>
        <button class="btn primary" type="submit">${moving?'Перенести':'Сохранить'}</button>
      </div></form>`);
    const form=box.querySelector('.ag-editor'), fields=form.elements;
    if(root.matchMedia?.('(min-width:960px)').matches) {
      form.querySelectorAll('details').forEach(section=>section.open=true);
    }
    form.addEventListener('invalid',event=>{
      const section=event.target.closest('details');
      if(section) section.open=true;
    },true);
    const value=name=>fields.namedItem(name).value.trim();
    const read=prefix=>value(prefix+'Date')&&value(prefix+'Time')?Date.parse(stamp(value(prefix+'Date'),value(prefix+'Time'))):NaN;
    const chosen=()=>Array.from(form.querySelectorAll('[name="reminders"]:checked'),el=>Number(el.value));
    const setTime=(prefix,ms)=>{
      fields.namedItem(prefix+'Date').value=dayOf(ms);
      fields.namedItem(prefix+'Time').value=hm(ms);
    };
    let duration=end-start;
    function preview() {
      const from=read('from'), until=read('to');
      const conflict=ctx.workspace.events.find(item=>item.status!=='cancelled'&&item.id!==ev?.id&&Date.parse(item.starts_at)<until&&Date.parse(item.ends_at)>from);
      form.querySelector('[data-ag-conflict]').textContent=conflict?'Пересечение · '+conflict.title+' · '+span(conflict.starts_at,conflict.ends_at):'';
      const reminders=chosen();
      form.querySelector('[data-ag-offsets]').textContent=reminders.length
        ?reminders.map(reminderText).join(' · '):'Выключено';
      const scheduled=reminders.map(offset=>from-offset*60000).filter(t=>t>Date.now());
      const text=scheduled.map(when).join(' · ');
      form.querySelector('[data-ag-preview]').textContent=(text?text+' МСК':'')+
        (scheduled.length<reminders.length?' Прошедшие напоминания не отправятся.':'');
    }
    form.onchange=event=>{
      const from=read('from');
      if(['fromDate','fromTime'].includes(event.target.name)&&Number.isFinite(from)) setTime('to',from+duration);
      const until=read('to');
      if(until>from) duration=until-from;
      preview();
    };
    preview();
    form.querySelector('[data-ag="cancel"]').onclick=()=>ctx.close();
    form.onsubmit=event=>{
      event.preventDefault();event.stopPropagation();
      const from=read('from'),until=read('to'),reminders=chosen();
      if(!value('title')) return errors(form,'Укажите название события');
      if(!(until>from)) return errors(form,'Окончание должно быть позже начала');
      if(value('join_url')&&!externalURL(value('join_url'))) {
        form.querySelector('.ag-details').open=true;
        return errors(form,'Проверьте ссылку на встречу');
      }
      if(reminders.length>5) {
        form.querySelector('.ag-alert-options').open=true;
        return errors(form,'Выберите до пяти напоминаний');
      }
      const payload={...(ev?{id:ev.id,version:ev.version}:{}),title:value('title'),
        starts_at:new Date(from).toISOString(),ends_at:new Date(until).toISOString(),time_zone:ZONE,
        status:value('status'),location:value('location'),join_url:value('join_url'),notes:value('notes'),
        reminders:reminders.filter(n=>from-n*60000>Date.now())};
      return commit(ctx,box,'event.save',payload,dayOf(from));
    };
  }
  function bindDrag(ctx,host) {
    let dragId=null, highlighted=null, pointer=null;
    const mark=cell=>{
      if(highlighted===cell) return;
      highlighted?.classList.remove('ag-target');
      highlighted=cell;
      cell?.classList.add('ag-target');
    };
    const finish=(id,date)=>{
      mark(null);dragId=null;
      const ev=findEvent(ctx,id);
      if(ev&&validDay(date)&&date!==dayOf(ev.starts_at)) editor(ctx,ev,date,true);
    };
    host.ondragstart=event=>{
      const source=event.target.closest('[draggable="true"]');
      if(!source || pointer) { event.preventDefault();return; }
      dragId=source.dataset.value;
      event.dataTransfer.effectAllowed='move';
      event.dataTransfer.setData('text/plain','calendar-event');
    };
    host.ondragover=event=>{
      const cell=event.target.closest('[data-ag-drop]');
      mark(dragId&&cell?cell:null);
      if(!dragId||!cell) return;
      event.preventDefault();event.dataTransfer.dropEffect='move';
    };
    host.ondrop=event=>{
      if(!dragId) return;
      event.preventDefault();
      finish(dragId,event.target.closest('[data-ag-drop]')?.dataset.agDrop);
    };
    host.ondragend=()=>{dragId=null;mark(null);};
    // Touch dragging is scoped to the grip so ordinary list scrolling stays native.
    host.onpointerdown=event=>{
      const grip=event.target.closest('.ag-grip');
      if(event.pointerType==='mouse'||!grip||pointer||CURRENT.mode==='day') return;
      event.preventDefault();
      grip.setPointerCapture(event.pointerId);
      pointer={id:event.pointerId,grip,x:event.clientX,y:event.clientY,moved:false};
    };
    host.onpointermove=event=>{
      if(!pointer||event.pointerId!==pointer.id) return;
      if(Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)>8) pointer.moved=true;
      if(!pointer.moved) return;
      pointer.grip.classList.add('ag-moving');
      mark(document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-ag-drop]'));
    };
    const endPointer=event=>{
      if(!pointer||event.pointerId!==pointer.id) return;
      const {grip,moved}=pointer;
      pointer=null;grip.classList.remove('ag-moving');
      if(moved) {
        const cancel=e=>{e.preventDefault();e.stopImmediatePropagation();};
        grip.addEventListener('click',cancel,{once:true,capture:true});
        setTimeout(()=>grip.removeEventListener('click',cancel,true),500);
      }
      finish(grip.dataset.value,event.type==='pointerup'?highlighted?.dataset.agDrop:null);
    };
    host.onpointerup=endPointer;
    host.onpointercancel=endPointer;
  }
  function render(ctx) {
    if(!CURRENT.date) select(ctx.today);
    const day=CURRENT.date, mode=CURRENT.mode;
    ctx.el.innerHTML=layout(ctx,day,mode);
    const host=ctx.el.querySelector('.ag');
    function navigate(d) {
      if(!validDay(d)||d<'1900-01-01'||d>'9900-12-31') return;
      select(d);render(ctx);
    }
    const picker=host.querySelector('[data-ag-date]');
    picker.onchange=()=>navigate(picker.value);
    picker.onclick=()=>{try{picker.showPicker?.();}catch{}};
    function changeMode(id) {
      CURRENT.mode=id;
      CURRENT.expanded=12;
      render(ctx);
      const target=root.matchMedia?.('(min-width:960px)').matches?'.ag-modes [aria-pressed=true]':'.ag-choose';
      ctx.el.querySelector(target)?.focus({preventScroll:true});
    }
    host.onclick=event=>{
      const button=event.target.closest('[data-ag]');
      if(!button) return;
      const {ag,value}=button.dataset;
      switch(ag) {
        case 'mode': changeMode(value);break;
        case 'choose-mode':
          ctx.choose({title:'Вид календаря',selected:mode,onSelect:changeMode,
            items:Object.entries(MODES).map(([id,label])=>({id,label}))});
          break;
        case 'now': navigate(ctx.today);break;
        case 'prev':
        case 'next': {
          const n=ag==='next'?1:-1;
          navigate(mode==='month'?shiftMonth(day,n):plus(day,n*(mode==='week'?7:1)));
          break;
        }
        case 'day': navigate(value);break;
        case 'new': open(ctx,null,day);break;
        case 'slot': editor(ctx,null,day,false,value);break;
        case 'task': ctx.openTask(value);break;
        case 'event': open(ctx,value);break;
        case 'move': {
          const ev=findEvent(ctx,value);
          if(ev) editor(ctx,ev,dayOf(ev.starts_at),true);
          break;
        }
        case 'more': CURRENT.expanded+=24;render(ctx);break;
      }
    };
    host.onkeydown=event=>{
      const focused=event.target.closest('.ag-pick');
      if(!focused) return;
      const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[event.key];
      if(!step) return;
      event.preventDefault();
      const next=plus(focused.dataset.value,step);
      navigate(next);ctx.el.querySelector('.ag-selected .ag-pick')?.focus();
    };
    bindDrag(ctx,host);
  }
  root.Agenda={render,open,select};
  if(typeof module!=='undefined'&&module.exports) module.exports={
    gridDays,period,shiftMonth,toRecords,visibleRecords,initialSlot,when,layout,externalURL
  };
})(typeof window==='undefined'?globalThis:window);
