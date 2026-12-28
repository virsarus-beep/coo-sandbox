/* The project owns the order, dependencies and start dates. The tasks own everything else. */
(function(root){
  'use strict';
  const labels={draft:'Черновик',active:'В работе',paused:'Приостановлен',done:'Завершён',archived:'В архиве'};
  const errors={cycle:'Эти задачи зависят друг от друга по кругу.',invalid_dependency:'Проверьте связи между задачами.',duplicate_task:'В проект уже добавлена эта задача.',period:'Проверьте сроки проекта и даты начала задач.',incomplete:'Сначала примите результаты всех задач.',reason:'Укажите причину изменения.'};
  const itemsOf=d=>d.stages.flatMap(s=>s.items);
  const dateOK=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
  function draft(p,today){
    const stages=(p?.stages||[]).map(s=>({id:s.id,title:s.title,items:s.items.map(i=>({
      task_id:i.task_id,start:i.start,depends:[...i.depends]
    }))}));
    return {title:p?.title||'',owner:p?.owner||'Я',start:p?.start||today,due:p?.due||'',
      plan_id:p?.plan_id||null,status:p?.status||'draft',goal:p?.goal||'',result:p?.result||'',
      budget:p?.budget??null,spent:p?.spent??null,notes:p?.notes||'',stages};
  }
  function validate(d,tasks){
    if(!d.title.trim()||!d.owner.trim())throw Error('Укажите название и руководителя проекта.');
    if(!dateOK(d.start)||!dateOK(d.due)||d.start>d.due)throw Error('Проверьте начало и срок проекта.');
    for(const n of [d.budget,d.spent])if(n!=null&&(!Number.isFinite(n)||n<0||n>1e12))throw Error('Проверьте суммы в рублях.');
    const items=itemsOf(d);
    if(items.length>1000||d.stages.length>120)throw Error('В проекте может быть до 120 этапов и 1 000 задач.');
    if(d.stages.some(s=>!s.title.trim()))throw Error('Укажите название каждого этапа.');
    const byId=new Map(items.map(i=>[i.task_id,i]));
    if(items.length!==byId.size)throw Error(errors.duplicate_task);
    const visiting=new Set(),done=new Set();
    function visit(id){
      if(visiting.has(id))throw Error(errors.cycle);
      if(done.has(id))return;
      const item=byId.get(id);
      if(!item||new Set(item.depends).size!==item.depends.length)throw Error(errors.invalid_dependency);
      visiting.add(id);
      item.depends.forEach(visit);
      visiting.delete(id);done.add(id);
    }
    for(const i of items){
      const task=tasks.get(i.task_id);
      if(!task)throw Error('Задача недоступна. Уберите её из проекта и повторите сохранение.');
      if(!dateOK(i.start)||task.due_date&&i.start>task.due_date)throw Error('Проверьте начало задачи «'+task.title+'».');
      if(d.status==='done'&&task.status!=='done')throw Error(errors.incomplete);
      visit(i.task_id);
    }
  }
  // Descendants cannot be prerequisites. Use an iterative walk even on long chains.
  function blocked(items,id){
    const out=new Map(),seen=new Set([id]);
    for(const it of items)for(const dep of it.depends){
      if(!out.has(dep))out.set(dep,[]);
      out.get(dep).push(it.task_id);
    }
    for(const key of seen)for(const child of out.get(key)||[])seen.add(child);
    return seen;
  }
  function unlink(doc,id){
    for(const s of doc.stages){
      s.items=s.items.filter(i=>i.task_id!==id);
      for(const i of s.items)i.depends=i.depends.filter(dep=>dep!==id);
    }
  }
  function payload(doc,project,why,who){
    const data={document:doc};
    if(project){
      if(!why.trim()||!who.trim())throw Error('Укажите инициатора и причину изменения.');
      Object.assign(data,{id:project.id,version:project.version,reason:why.trim(),initiator:who.trim()});
    }
    return data;
  }
  function open(ctx,project=null,options={}){
    const e=ctx.esc, date=ctx.date, doc=draft(project,ctx.today);
    const tasks=new Map((project?.tasks||[]).map(t=>[t.id,t]));
    const owners=[...new Set(['Я',...(ctx.workspace.people||[]).map(p=>p.name),doc.owner])];
    const plans=(ctx.workspace.planning||[]).filter(p=>p.kind==='plan').map(p=>[p.id,p.title]);
    const choices=(rows,selected)=>rows.map(([v,k])=>`<option value="${e(v)}"${selected===v?' selected':''}>${e(k)}</option>`).join('');
    const dropdown=(key,caption,list,selected)=>`<label class="field">${caption}<select name="${key}">${choices(list,selected)}</select></label>`;
    const entry=(k,label,type='text',extra='')=>`<label class="field">${label}<input type="${type}" name="${k}" value="${e(doc[k])}" ${extra}></label>`;
    const memo=(k,label)=>`<label class="field">${label}<textarea rows="2" name="${k}" maxlength="4000">${e(doc[k])}</textarea></label>`;
    const money='min="0" max="1000000000000" step="0.01" inputmode="decimal" placeholder="Не задано"';
    const button=(key,label,style='',attrs='')=>`<button type="button" class="${style}" data-pe="${key}" ${attrs}>${label}</button>`;
    const box=ctx.modal(project?'Изменить проект':'Новый проект',`
      <form class="pe" autocomplete="off" novalidate>
        <div data-items></div>
        <div data-main>
          <details class="pe-part" data-about ${options.taskId?'':'open'}>
            <summary>Параметры проекта</summary>
            <div class="pe-grid">
              ${entry('title','Название проекта','text','required maxlength="200"')}
              <div class="pe-pair">${entry('start','Начало','date','required')}${entry('due','Срок проекта','date','required')}</div>
              <div class="pe-pair">${dropdown('owner','Руководитель',owners.map(o=>[o,o]),doc.owner)}${dropdown('status','Статус',Object.entries(labels),doc.status)}</div>
              ${dropdown('plan_id','Связанный план',[['','Без плана'],...plans],doc.plan_id||'')}
              ${memo('goal','Цель проекта')}
            </div>
          </details>
          <details class="pe-part">
            <summary>Бюджет, результат и заметки</summary>
            <div class="pe-grid">
              <div class="pe-pair">${entry('budget','Бюджет, ₽','number',money)}${entry('spent','Расходы, ₽','number',money)}</div>
              ${memo('result','Результат')}${memo('notes','Решения и препятствия')}
            </div>
          </details>
          <details class="pe-part" data-list open>
            <summary>Этапы и задачи</summary>
            <div data-stages></div>
            ${button('add','＋ Добавить этап','pe-link')}
          </details>
        </div>
        ${project?`<div class="pe-audit">
          <label class="field">Инициатор<input name="initiator" maxlength="120" value="Я" required></label>
          <label class="field">Причина изменения<input name="reason" maxlength="2000" placeholder="Почему меняется проект" required></label>
        </div>`:''}
        <p class="pe-error" role="alert" hidden></p>
        <div class="pe-footer">${button('cancel','Отмена','btn')}<button type="submit" class="btn primary">${project?'Сохранить':'Создать проект'}</button></div>
      </form>
      <section class="pe pe-picker" data-picker hidden></section>`);
    const $=sel=>box.querySelector(sel);
    const form=$('form'),fields=form.elements,main=$('[data-main]'),stages=$('[data-stages]'),panel=$('[data-items]'),picker=$('[data-picker]'),error=$('.pe-error');
    let active=null,request=0,timer,savedScroll=0,expanded=new Set();
    function alertUser(message){
      error.hidden=false;error.textContent=message;
      error.scrollIntoView({block:'nearest'});
    }
    function clearError(){error.hidden=true;error.textContent='';}
    function update(){
      for(const key of ['title','owner','start','due','goal','result','notes','status','plan_id'])doc[key]=fields.namedItem(key).value.trim();
      doc.plan_id=doc.plan_id||null;
      for(const key of ['budget','spent']){
        const field=fields.namedItem(key);
        doc[key]=field.validity.badInput?NaN:field.value===''?null:field.valueAsNumber;
      }
    }
    const taskTitle=i=>tasks.get(i.task_id)?.title||'Задача недоступна';
    const dueLabel=t=>t?.due_date?(t.due_label||date(t.due_date)):'Без срока';
    function drawStages(){
      stages.innerHTML=doc.stages.map((s,idx)=>`
        <details class="pe-stage" data-index="${idx}" ${expanded.has(s.id)?'open':''}>
          <summary><b>${idx+1}. ${e(s.title)||'Новый этап'}</b><span>${s.items.length}</span></summary>
          <div class="pe-row"><input data-name maxlength="200" value="${e(s.title)}" aria-label="Название этапа">
            <button type="button" class="pe-icon pe-actions" aria-label="Действия с этапом" aria-controls="stage-tools-${idx}" aria-expanded="false" data-pe="actions">•••</button>
            <div class="pe-tools" id="stage-tools-${idx}">
              ${button('up','↑ Выше','pe-link','aria-label="Этап выше" '+(!idx?'disabled':''))}
              ${button('down','↓ Ниже','pe-link','aria-label="Этап ниже" '+(idx===doc.stages.length-1?'disabled':''))}
              ${button('drop','Убрать','pe-link pe-danger','aria-label="Убрать этап"')}
            </div></div>
          ${s.items.map(i=>button('item',`<span>${e(taskTitle(i))}<small>${e(tasks.get(i.task_id)?.assignee_display)} · ${e(date(i.start))} – ${e(dueLabel(tasks.get(i.task_id)))}</small></span><i>›</i>`,'pe-task',`data-task="${e(i.task_id)}"`)).join('')}
          ${button('pick','＋ Выбрать задачи','pe-link')}
        </details>`).join('');
    }
    function editTask(id){
      const group=doc.stages.find(s=>s.items.some(i=>i.task_id===id));
      if(!group)return;
      active=group.items.find(i=>i.task_id===id);
      const task=tasks.get(id),items=itemsOf(doc),excluded=blocked(items,id);
      const candidates=items.filter(i=>!excluded.has(i.task_id));
      main.hidden=true;
      panel.innerHTML=`<div class="pe-grid">
        <h3>${e(taskTitle(active))}</h3>
        <p class="pe-hint">${e(task?.assignee_display)} · Срок в карточке задачи · ${e(dueLabel(task))}</p>
        <div class="pe-pair">
          <label class="field">Начало работы<input type="date" data-start required value="${e(active.start)}" ${task?.due_date?`max="${e(task.due_date)}"`:''}></label>
          ${dropdown('stage','Этап',doc.stages.map(s=>[s.id,s.title||'Новый этап']),group.id)}
        </div>
        ${candidates.length?`<div class="pe-deps"><strong>Какие задачи выполнить сначала</strong>
          <div class="pe-scroll">${candidates.map(i=>`<label><input type="checkbox" data-dep value="${e(i.task_id)}" ${active.depends.includes(i.task_id)?'checked':''}><span>${e(taskTitle(i))}<small>${e(tasks.get(i.task_id)?.assignee_display)} · ${e(dueLabel(tasks.get(i.task_id)))}</small></span></label>`).join('')}</div>
        </div>`:'<p class="pe-hint">Нет других задач, от которых может зависеть начало работы.</p>'}
        <p class="pe-hint" data-notice></p>
        <div class="pe-split">${button('back','← К этапам','pe-link')}${button('unlink','Убрать из проекта','pe-link pe-danger')}</div></div>`;
      box.scrollTop=0;updateItem();
    }
    function updateItem(){
      if(!active)return;
      const current=doc.stages.find(s=>s.items.includes(active));
      const target=doc.stages.find(s=>s.id===fields.namedItem('stage').value);
      if(target&&target!==current){current.items=current.items.filter(i=>i!==active);target.items.push(active);expanded.add(target.id);}
      active.start=$('[data-start]').value;
      active.depends=Array.from(panel.querySelectorAll('[data-dep]:checked'),x=>x.value);
      const late=active.depends.some(k=>tasks.get(k)?.due_date>active.start);
      $('[data-notice]').textContent=late?'Предыдущая задача заканчивается позже выбранного начала. Сверьте сроки.':'';
    }
    function toStages(){
      panel.innerHTML='';active=null;main.hidden=false;drawStages();
      box.scrollTop=savedScroll;
    }
    function selectTasks(stage){
      const linked=new Set(itemsOf(doc).map(i=>i.task_id));
      const selected=new Map();
      const plan=fields.namedItem('plan_id').value;
      form.hidden=true;picker.hidden=false;box.scrollTop=0;
      picker.innerHTML=`
        <h3>${e(stage.title||'Новый этап')}</h3>
        <input type="search" aria-label="Поиск задач" placeholder="Название или исполнитель" maxlength="160">
        ${plan?'<label class="pe-limit"><input type="checkbox" data-plan checked> Только задачи связанного плана</label>':''}
        <div data-found aria-live="polite"></div>
        <div class="pe-footer">${button('stop','Назад','btn')}${button('link','Добавить','btn primary','disabled')}</div>`;
      const found=$('[data-found]'),search=$('[type=search]'),link=$('[data-pe=link]');
      const refresh=async(page=1)=>{
        if(!picker.isConnected||picker.hidden)return;
        const ticket=++request;
        found.innerHTML='<p class="pe-hint">Загружаем задачи…</p>';
        try{
          const data=await ctx.api('task.list',{filter:'all',plan_id:$('[data-plan]')?.checked?plan:null,q:search.value.trim(),limit:25,page});
          if(ticket!==request||!picker.isConnected)return;
          if(!data.total){found.innerHTML='<p class="pe-hint">Нет задач по этому запросу.</p>';return;}
          for(const row of data.rows)if(!linked.has(row.id))tasks.set(row.id,row);
          const pages=Math.ceil(data.total/25);
          found.innerHTML=`
            <div class="pe-choice">${data.rows.map(t=>`<label>
              <input type="checkbox" data-choice value="${e(t.id)}" ${linked.has(t.id)?'disabled checked':selected.has(t.id)?'checked':''}>
              <span>${e(t.title)}<small>${e(t.assignee_display)} · ${e(dueLabel(t))}${linked.has(t.id)?' · Уже в проекте':''}</small></span></label>`).join('')}</div>
            ${pages>1?`<div class="pe-split">${button('page','←','pe-icon',`aria-label="Предыдущая страница" data-page="${page-1}" ${page===1?'disabled':''}`)}<span>${page} / ${pages}</span>${button('page','→','pe-icon',`aria-label="Следующая страница" data-page="${page+1}" ${page===pages?'disabled':''}`)}</div>`:''}`;
        }catch(err){
          if(ticket===request&&picker.isConnected)found.innerHTML=`<p class="pe-error">${e(err.message)}</p>${button('page','Повторить','pe-link',`data-page="${page}"`)}`;
        }
      };
      search.oninput=()=>{clearTimeout(timer);request++;timer=setTimeout(()=>refresh(),250);};
      search.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();clearTimeout(timer);refresh();}};
      picker.onchange=ev=>{
        const target=ev.target;
        if(target.matches('[data-plan]')){clearTimeout(timer);refresh();}
        if(!target.matches('[data-choice]'))return;
        if(target.checked)selected.set(target.value,tasks.get(target.value));
        else selected.delete(target.value);
        link.disabled=!selected.size;
        link.textContent=selected.size?'Добавить · '+selected.size:'Добавить';
      };
      picker.onclick=ev=>{
        const b=ev.target.closest('button');
        if(!b)return;
        const key=b.dataset.pe;
        clearTimeout(timer);
        if(key==='page'){box.scrollTop=0;refresh(+b.dataset.page);return;}
        if(key==='link'){
          const begin=fields.namedItem('start').value||ctx.today;
          for(const t of selected.values()){
            if(linked.has(t.id))continue;
            stage.items.push({task_id:t.id,start:t.due_date&&t.due_date<begin?t.due_date:begin,depends:[]});
          }
          expanded.add(stage.id);
        }
        request++;picker.hidden=true;picker.replaceChildren();picker.onclick=null;picker.onchange=null;
        form.hidden=false;drawStages();box.scrollTop=savedScroll;
        if(key==='link'&&selected.size===1)editTask(selected.keys().next().value);
      };
      refresh();
    }
    function syncExpanded(){
      expanded=new Set(Array.from(stages.querySelectorAll('details[open]'),n=>doc.stages[+n.dataset.index].id));
    }
    stages.oninput=ev=>{
      if(!ev.target.matches('[data-name]'))return;
      const pane=ev.target.closest('[data-index]'),idx=+pane.dataset.index;
      doc.stages[idx].title=ev.target.value.trim();
      pane.querySelector('summary b').textContent=(idx+1)+'. '+(doc.stages[idx].title||'Новый этап');
    };
    form.addEventListener('change',ev=>{
      if(active&&panel.contains(ev.target))updateItem();
    });
    form.onclick=ev=>{
      const b=ev.target.closest('[data-pe]');
      if(!b||form.inert)return;
      clearError();
      const key=b.dataset.pe;
      if(key==='actions'){
        b.setAttribute('aria-expanded',String(b.getAttribute('aria-expanded')!=='true'));
        return;
      }
      if(key==='cancel')return ctx.close();
      if(key==='back'){updateItem();toStages();return;}
      if(key==='unlink'){
        if(root.confirm('Убрать задачу и её связи из проекта? Сама задача сохранится.')){
          unlink(doc,active.task_id);toStages();
        }
        return;
      }
      syncExpanded();
      const idx=Number(b.closest('[data-index]')?.dataset.index),stage=doc.stages[idx];
      if(key==='item'||key==='pick'){
        savedScroll=box.scrollTop;
        if(key==='pick')selectTasks(stage);
        else editTask(b.dataset.task);
        return;
      }
      if(key==='add'){
        if(doc.stages.length>=120)return alertUser('В проекте может быть до 120 этапов.');
        const id='s'+crypto.randomUUID();
        doc.stages.push({id,title:'',items:[]});expanded.add(id);drawStages();
        stages.lastElementChild.querySelector('[data-name]').focus();return;
      }
      if(key==='drop'){
        if(stage.items.length)return alertUser('Сначала переместите задачи в другой этап или уберите их из проекта.');
        if(stage.title&&!root.confirm('Убрать этот этап?'))return;
        doc.stages.splice(idx,1);
      }
      if(key==='up'||key==='down'){
        const n=idx+(key==='up'?-1:1);
        if(!doc.stages[n])return;
        [doc.stages[idx],doc.stages[n]]=[doc.stages[n],stage];
      }
      drawStages();
    };
    form.oninput=clearError;
    form.onsubmit=async ev=>{
      ev.preventDefault();
      if(form.inert||form.hidden)return;
      clearError();update();updateItem();
      const invalid=Array.from(form.elements).find(field=>field.willValidate&&!field.validity.valid);
      if(invalid){
        if(main.contains(invalid)&&active)toStages();
        const details=invalid.closest('details');if(details)details.open=true;
        invalid.focus();invalid.reportValidity();return;
      }
      let data;
      try{
        validate(doc,tasks);
        data=payload(doc,project,fields.namedItem('reason')?.value,fields.namedItem('initiator')?.value);
      }catch(err){
        if(!active)$('[data-about]').open=true;
        alertUser(err.message);return;
      }
      form.inert=true;
      form.setAttribute('aria-busy','true');
      let saved;
      try{saved=await ctx.mutate('project.save',data);}
      catch(err){
        if(box.isConnected)alertUser(errors[err.code]||err.message);
        return;
      }finally{form.inert=false;form.removeAttribute('aria-busy');}
      if(!box.isConnected)return;
      ctx.close();ctx.toast(project?'Изменения сохранены':'Проект создан');
      options.afterSave?.(saved.id);
    };
    drawStages();
    if(options.taskId)editTask(options.taskId);
  }
  root.ProjectEditor={open};
  if(typeof module!=='undefined'&&module.exports)module.exports={open,draft,validate,blocked,unlink,payload};
})(globalThis);
