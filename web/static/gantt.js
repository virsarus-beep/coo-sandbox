/* All values displayed here come from the project and its linked task records. */
(function(root){
  'use strict';
  const DAY=86400000;
  const months=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
  const esc=v=>String(v??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const iso=n=>new Date(n*DAY).toISOString().slice(0,10);
  const number=v=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(v||''))return null;
    const n=Date.parse(v+'T00:00:00Z')/DAY;
    return Number.isFinite(n)&&iso(n)===v?n:null;
  };
  const date=n=>n==null?'Нет срока':iso(n).split('-').reverse().join('.');
  const weekday=n=>(n%7+10)%7;
  const day=n=>Number(iso(n).slice(-2));
  const month=n=>months[Number(iso(n).slice(5,7))-1];
  const textDate=(a,b)=>a===b?date(a):date(a)+' – '+date(b);
  const round=n=>Math.round(n*10)/10;
  const icons={
    edit:'M3 10h10M7 3v4m9-4v4M10 21H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3M14 18l6-6 2 2-6 6-3 1z',
    link:'M3 5h8v4H3zM14 15h7v4h-7zM7 9v6a2 2 0 0 0 2 2h3m-2-2 2 2-2 2',
    more:'m8 5 7 7-7 7',
    check:'m4 12 5 5 11-11'
  };
  const icon=k=>`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
  const labels={done:'Выполнена',submitted:'На проверке',in_progress:'В работе',assigned:'По плану',opened:'Открыта',archived:'В архиве',risk:'Под угрозой',late:'Просрочена',waiting:'Ждёт предыдущую задачу'};
  function model(p,options={}){
    const tasks=new Map((p.tasks||[]).map(t=>[t.id,t]));
    const today=number(options.today);
    const dates=[number(p.start),number(p.due)];
    const groups=(p.stages||[]).map((s,ix)=>{
      const rows=[];
      for(const item of s.items||[]){
        const t=tasks.get(item.task_id);
        if(!t)continue;
        const flag=options.risks?.get(t.id)||{};
        const due=number(t.due_date),start=number(item.start)??due;
        const valid=start!=null&&due!=null&&start<=due;
        const fixed=['done','archived','submitted'].includes(t.status);
        const control=fixed?null:number(t.followup_date);
        const late=flag.late||(today!=null&&due!=null&&due<today);
        const opened=t.status==='assigned'&&t.assignee_display!=='Я'&&(t.display_status==='opened'||t.first_opened_at);
        const tone=fixed?t.status:late?'late':flag.risk||due!=null&&due<start?'risk':flag.waiting?'waiting':t.status==='in_progress'?'in_progress':opened?'opened':'assigned';
        const prev=p.baseline?.tasks?.[t.id];
        const a=number(prev?.start),b=number(prev?.due);
        const baseline=a!=null&&b!=null&&b>=a&&(a!==start||b!==due)?[a,b]:null;
        const progress=t.progress||{};
        const percent=progress.total>0?Math.min(100,Math.max(0,Math.round(progress.completed*100/progress.total)))||0:0;
        const deadline=t.due_label||date(due),period=t.due_precision&&t.due_precision!=='day';
        const range=valid?(period?'Период: '+deadline:textDate(start,due)):due==null?'Срок не назначен':'Начало позже срока';
        const after=(item.depends||[]).map(id=>tasks.get(id)?.title).filter(Boolean);
        const description=[t.title,t.assignee_display,range,control!=null?'Контроль '+date(control)+', '+(t.followup_time||'09:00')+' МСК':'',labels[tone],opened&&tone!=='opened'?'Ссылка открыта':'',flag.reason,
          after.length?'После выполнения: '+after.join(', '):'',baseline?'Исходный план: '+textDate(a,b):'',
          progress.total?'Пункты чек-листа: '+progress.completed+' из '+progress.total:''].filter(Boolean).join(' · ');
        rows.push({id:t.id,title:t.title,owner:t.assignee_display,start,due,control,valid,tone,percent,deadline,period,description,depends:item.depends||[],baseline});
        if(valid)dates.push(start,due);
        if(control!=null)dates.push(control);
        if(baseline)dates.push(...baseline);
      }
      const scheduled=rows.filter(r=>r.valid);
      return {id:s.id,index:ix,title:s.title,rows,start:scheduled.length?Math.min(...scheduled.map(r=>r.start)):null,
        due:scheduled.length?Math.max(...scheduled.map(r=>r.due)):null};
    });
    const defined=dates.filter(n=>n!=null);
    if(!defined.length)defined.push(today??0);
    const first=Math.min(...defined),last=Math.max(...defined);
    return {groups,first,last,count:last-first+1,today:today!=null&&today>=first&&today<=last?today:null};
  }
  function dimensions(m,width,mode){
    const size=Math.max(254,Math.floor(width)-2);
    const left=Math.round(size<520?Math.max(130,Math.min(198,size*.46)):Math.min(345,Math.max(198,size*.34)));
    const space=size-left;
    const detail=m.count<=420;
    const scale=mode==='days'&&detail?'days':mode==='weeks'&&detail?'weeks':
      (space/m.count>=21?'days':detail?'weeks':'months');
    const chart=Math.max(space,m.count*(scale==='days'?(mode==='days'?36:21):scale==='weeks'?(mode==='weeks'?13:6):0));
    return {width:chart+left,scale,left,chart,unit:chart/m.count};
  }
  // Sizing is in CSS pixels. Fixed row heights keep paths aligned while either axis scrolls.
  const stageHeight=44,taskHeight=54;
  function geometry(m,d,collapsed){
    const rows=[],visible=new Map();
    let y=0;
    for(const group of m.groups){
      rows.push({stage:true,y,...group});y+=stageHeight;
      if(collapsed.has(group.index))continue;
      for(const r of group.rows){
        const x1=round((r.start-m.first)*d.unit)+1,x2=round((r.due+1-m.first)*d.unit)-1;
        const row={...r,y,x1,x2,cy:y+taskHeight/2};
        rows.push(row);visible.set(r.id,row);y+=taskHeight;
      }
    }
    const links=[];
    for(const to of visible.values()) {
      if(!to.valid)continue;
      for(const id of to.depends){
        const from=visible.get(id);
        if(!from?.valid)continue;
        // Approach from above or below to remain legible on consecutive days and short bars.
        const side=to.cy>from.cy?1:-1;
        const endX=round((to.x1+Math.min(to.x1+16,to.x2))/2);
        const endY=to.cy-side*10;
        const startX=round((from.x2+Math.max(from.x1,from.x2-14))/2);
        const lane=from.cy+side*18;
        // Route long links along the predecessor edge so they do not obscure the final bar.
        const turn=Math.abs(to.cy-from.cy)>taskHeight ? `V${to.cy-side*17}H${endX}` : `V${lane}H${endX}`;
        const path=`M${startX} ${from.cy+side*9}${turn}V${endY-side*2}m-3 ${-3*side} 3 ${3*side} 3 ${-3*side}`;
        links.push({from:id,to:to.id,path,warning:to.tone==='risk'||to.tone==='late'});
      }
    }
    return {rows,links,height:y};
  }
  function ticks(m,d){
    const days=d.scale==='days',bands=[],cells=[],lines=[];
    const position=(i,end)=>`left:${round((i-m.first)*d.unit)}px;width:${round((end-i+1)*d.unit)}px`;
    const years=iso(m.first).slice(0,4)!==iso(m.last).slice(0,4);
    if(d.scale==='months'){
      const slices=Math.max(1,Math.floor(d.chart/70));
      for(let j=0;j<slices;j++){
        const a=m.first+Math.floor(j*m.count/slices),b=m.first+Math.floor((j+1)*m.count/slices)-1;
        cells.push(`<span style="${position(a,b)}">${date(a).slice(0,5)}<small>${iso(a).slice(0,4)}</small></span>`);
        lines.push(`<i style="${position(a,b)}"></i>`);
      }
    }else{
      for(let i=m.first;i<=m.last;){
        const end=Math.min(m.last,i+6-weekday(i));
        const count=end-i+1,px=d.unit*count;
        const title=day(i)+(day(i)!==day(end)?'–'+day(end):'');
        const label=days?(px>97?title+' '+month(end):px>53?month(end):''):(px>=title.length*6+2?title:px>20?day(i):'');
        const x=position(i,end);
        bands.push(`<span style="${x}" title="${textDate(i,end)}">${label}${!days&&px>23?`<small>${month(i)}${years&&px>=66?' '+iso(i).slice(0,4):''}</small>`:''}</span>`);
        for(let n=i;n<=end;n++){
          const classes=[weekday(n)===0?'pg-mon':'',weekday(n)>4?'pg-off':'',m.today===n?'pg-current':''].join(' ');
          const pos=position(n,n);
          if(days)cells.push(`<span class="${classes}" style="${pos}"><b>${day(n)}</b></span>`);
          lines.push(`<i class="${classes}" style="${pos}"></i>`);
        }
        i=end+1;
      }
    }
    return {axis:`<div class="pg-axis pg-${d.scale}">${bands.join('')}${cells.join('')}</div>`,
      grid:`<div class="pg-grid pg-${d.scale}" aria-hidden="true">${lines.join('')}</div>`};
  }
  const span=(offset,size)=>`left:${round(offset)}px;width:${round(Math.max(3,size))}px`;
  function rowHtml(r,m,d,collapsed,canEdit){
    if(r.stage){
      const closed=collapsed.has(r.index);
      const n=r.rows.filter(t=>t.tone==='done').length;
      const mark=r.start==null?'':`<i style="${span((r.start-m.first)*d.unit+2,(r.due-r.start+1)*d.unit-4)}"></i>`;
      return `<div class="pg-row pg-stage">
        <button type="button" class="pg-side" data-fold="${r.index}" aria-expanded="${!closed}" title="${esc(r.title)}">
          ${icon('more')}<strong>${esc(r.title)}</strong><small>${n}/${r.rows.length}</small>
        </button><div class="pg-cap" aria-hidden="true">${mark}</div></div>`;
    }
    const id=esc(r.id),hint=esc(r.description);
    const baseline=r.baseline?`<i class="pg-baseline" style="${span((r.baseline[0]-m.first)*d.unit+1,(r.baseline[1]-r.baseline[0]+1)*d.unit-2)}"></i>`:'';
    const wide=r.x2-r.x1>84;
    const watch=r.control==null?'':`<i class="pg-control ${r.valid?'pg-control-with-bar':''}" style="left:${round((r.control-m.first+.5)*d.unit)}px" title="Контроль ${date(r.control)}" aria-hidden="true"></i>`;
    const missing=r.control!=null&&r.due==null?'Срок не назначен':r.due==null?'Нет срока':'Проверить даты';
    const bar=r.valid?`<i class="pg-bar" style="${span(r.x1,r.x2-r.x1)}">
      ${r.tone==='in_progress'?`<i style="width:${r.percent}%"></i>`:''}
      ${r.tone==='done'&&r.x2-r.x1>=17?icon('check'):wide?`<b>${r.period?esc(r.deadline):date(r.start).slice(0,5)+'–'+date(r.due).slice(0,5)}</b>`:''}</i>`:
      `<strong class="pg-missing">${missing}</strong>`;
    return `<div class="pg-row pg-task pg-${r.tone}" data-row="${id}">
      <div class="pg-side">
        <button type="button" data-open="${id}" title="${hint}" aria-label="${hint}" class="pg-name">
          <strong>${esc(r.title)}</strong>
          <small><span>${esc(r.owner)}</span>${r.due!=null?`<time>${esc(r.deadline)}</time>`:r.control!=null?`<time class="pg-watch-date" title="Контроль ${date(r.control)}">${date(r.control)}</time>`:'<time>Нет срока</time>'}</small>
        </button>
        ${canEdit?`<button type="button" class="pg-edit" data-edit="${id}" title="Изменить этап и зависимости" aria-label="Изменить график задачи «${esc(r.title)}»">${icon('edit')}</button>`:''}
      </div>
      <button type="button" class="pg-track" data-open="${id}" title="${hint}" aria-label="${hint}" tabindex="-1">${baseline}${bar}${watch}</button>
    </div>`;
  }
  function markup(m,d,collapsed=new Set(),showLinks=true,canEdit=true){
    const g=geometry(m,d,collapsed);
    const ticksHtml=ticks(m,d);
    const edges=showLinks&&g.links.length?`<svg class="pg-edges" aria-hidden="true" width="${d.chart}" height="${g.height}">
      ${g.links.map(link=>`<path data-from="${esc(link.from)}" data-to="${esc(link.to)}" class="${link.warning?'pg-danger':''}" d="${link.path}"/>`).join('')}</svg>`:'';
    const today=m.today===null?'':`<i class="pg-now" aria-hidden="true" style="left:calc(var(--pg-left) + ${round((m.today-m.first+.5)*d.unit)}px)"></i>`;
    return `<div class="pg-sheet" style="--pg-left:${d.left}px;--pg-stage:${stageHeight}px;--pg-task:${taskHeight}px;width:${d.width}px">
      <div class="pg-row pg-head"><div class="pg-side"><b>Задача и дата</b><small>${textDate(m.first,m.last)}</small></div>${ticksHtml.axis}</div>
      <div class="pg-canvas">${ticksHtml.grid}${today}${edges}${g.rows.map(r=>rowHtml(r,m,d,collapsed,canEdit)).join('')}</div>
    </div>`;
  }
  function render(el,project,options={}){
    const m=model(project,options);
    const rows=m.groups.flatMap(g=>g.rows);
    if(!rows.length){el.innerHTML='<p class="hint">Добавьте задачи в этапы проекта, чтобы увидеть график.</p>';return;}
    const collapsed=new Set();
    let links=true,scale='auto',lastWidth=0;
    const scales=[{id:'auto',label:'Обзор'},{id:'days',label:'Дни'},{id:'weeks',label:'Недели'}];
    const canChoose=m.count<=420&&typeof options.choose==='function';
    const tones=new Set(rows.map(t=>t.tone));
    const key=Array.from(tones,k=>`<span class="pg-${k}"><i></i>${labels[k]}</span>`).join('');
    el.innerHTML=`<section class="pg" aria-label="Диаграмма Ганта">
      <div class="pg-top">
        ${canChoose?'<button class="view-picker" type="button" aria-haspopup="dialog" data-scale-picker></button>':''}
        ${m.count<=420?`<div class="pg-switch" role="group" aria-label="Масштаб графика">
          ${scales.map(s=>`<button type="button" data-scale="${s.id}">${s.label}</button>`).join('')}
        </div>`:'<strong>По месяцам</strong>'}
        ${rows.some(t=>t.depends.length)?`<button type="button" data-links aria-pressed="true" class="pg-toggle" title="Показать зависимости">${icon('link')}Связи</button>`:''}
      </div>
      <div class="pg-scroll" tabindex="0" role="region" aria-label="Сроки и зависимости с ${date(m.first)} по ${date(m.last)}"></div>
      <div class="pg-key">${key}${rows.some(r=>r.control!=null)?'<span class="pg-control-key"><i></i>Контроль</span>':''}${rows.some(r=>r.baseline)?'<span class="pg-base-key"><i></i>Исходный план</span>':''}${m.today!=null?`<span class="pg-today-key"><i></i>${date(m.today)}</span>`:''}</div>
    </section>`;
    const host=el.querySelector('.pg'),panel=host.querySelector('.pg-scroll'),picker=host.querySelector('[data-scale-picker]');
    const draw=()=>{
      const width=panel.clientWidth+2;
      if(!panel.isConnected||width<3)return;
      lastWidth=width;
      const d=dimensions(m,width,scale);
      if(picker)picker.textContent='Масштаб · '+scales.find(s=>s.id===scale).label;
      for(const b of host.querySelectorAll('[data-scale]'))b.setAttribute('aria-pressed',String(b.dataset.scale===scale));
      panel.innerHTML=markup(m,d,collapsed,links,typeof options.editItem==='function');
    };
    const changeScale=id=>{scale=id;draw();panel.scrollLeft=0};
    host.onclick=ev=>{
      const b=ev.target.closest('button');
      if(!b)return;
      const data=b.dataset;
      if(data.open)return options.openTask?.(data.open);
      if(data.edit)return options.editItem?.(data.edit);
      if(picker&&b===picker)return options.choose({title:'Масштаб графика',items:scales,selected:scale,onSelect:changeScale});
      if(data.scale)changeScale(data.scale);
      if('links' in data){links=!links;b.setAttribute('aria-pressed',String(links));draw();}
      if('fold' in data){
        const k=Number(data.fold);
        if(collapsed.has(k))collapsed.delete(k);else collapsed.add(k);
        draw();panel.querySelector('[data-fold="'+k+'"]')?.focus({preventScroll:true});
      }
    };
    let hovered=null;
    const focus=id=>{
      if(hovered===id)return;
      hovered=id;
      for(const path of panel.querySelectorAll('.pg-edges path')){
        const match=id&&(path.dataset.from===id||path.dataset.to===id);
        path.classList.toggle('pg-focus',!!match);path.classList.toggle('pg-fade',!!id&&!match);
      }
    };
    panel.onpointerover=panel.onfocusin=ev=>focus(ev.target.closest('[data-row]')?.dataset.row);
    panel.onpointerleave=panel.onfocusout=()=>focus(null);
    draw();
    if(typeof ResizeObserver==='function'){
      const observer=new ResizeObserver(()=>{
        if(!panel.isConnected)observer.disconnect();
        else if(panel.clientWidth+2!==lastWidth)draw();
      });
      observer.observe(panel);
    }
  }
  root.ProjectGantt={render};
  if(typeof module!=='undefined'&&module.exports)module.exports={model,dimensions,geometry,markup};
})(globalThis);
