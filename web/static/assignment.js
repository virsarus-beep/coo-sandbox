export const API_BASE = 'https://zoctuhhxmobxzzgqgmtn.supabase.co/functions/v1/coo-tasks';
const TOKEN = /^[a-f0-9]{64}$/;
const STATUSES = {assigned: 'Новая', opened: 'Открыта', in_progress: 'В работе', submitted: 'На проверке', done: 'Выполнено', archived: 'В архиве'};

export function extractToken(fragment) {
  const match = typeof fragment === 'string' && /^#token=([a-f0-9]{64})$/.exec(fragment);
  return match ? match[1] : null;
}
export function escapeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[character]));
}
export function safeEvidence(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u0020\u007f]/.test(value)) return null;
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null; }
  catch { return null; }
}
export function formatDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T12:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return null;
  return `${value.slice(8, 10)}.${value.slice(5, 7)}.${value.slice(0, 4)}`;
}
export function formatDateTime(value) {
  const parsed = new Date(value);
  if (!value || !Number.isFinite(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('ru-RU', {timeZone: 'Europe/Moscow', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'}).format(parsed) + ' МСК';
}
export function validateTask(value) {
  if (!value || typeof value !== 'object' || typeof value.id !== 'string' || typeof value.title !== 'string'
      || typeof value.assignee_display !== 'string' || typeof value.purpose !== 'string' || !Object.hasOwn(STATUSES, value.status)
      || !Number.isSafeInteger(value.version) || value.version < 1 || !Array.isArray(value.sections)
      || value.sections.length > 100 || !Array.isArray(value.completed_ids) || !value.progress
      || !Number.isSafeInteger(value.progress.completed) || !Number.isSafeInteger(value.progress.total)) throw new Error('invalid_task');
  const itemIds = new Set(), sectionIds = new Set();
  for (const section of value.sections) {
    if (!section || typeof section.id !== 'string' || typeof section.title !== 'string' || !Array.isArray(section.items)
        || section.items.length > 200 || sectionIds.has(section.id)) throw new Error('invalid_task');
    sectionIds.add(section.id);
    for (const item of section.items) {
      if (!item || typeof item.id !== 'string' || typeof item.text !== 'string' || itemIds.has(item.id)) throw new Error('invalid_task');
      itemIds.add(item.id);
    }
  }
  const completed = new Set(value.completed_ids);
  if (completed.size !== value.completed_ids.length || [...completed].some(id => typeof id !== 'string' || !itemIds.has(id))
      || value.progress.total !== itemIds.size || value.progress.completed !== completed.size) throw new Error('invalid_task');
  for (const field of ['due_date', 'followup_date']) if (value[field] != null && !formatDate(value[field])) throw new Error('invalid_task');
  if (value.comment != null && typeof value.comment !== 'string') throw new Error('invalid_task');
  if (value.evidence_url != null && !safeEvidence(value.evidence_url)) throw new Error('invalid_task');
  return value;
}
export class AssignmentError extends Error {
  constructor(code, status = 0, task = null) { super(code); this.code = code; this.status = status; this.task = task; }
}
export async function assignmentRequest(token, method = 'GET', body = null, fetcher = globalThis.fetch) {
  if (!TOKEN.test(token || '')) throw new AssignmentError('inaccessible', 404);
  if (!['GET', 'POST'].includes(method)) throw new AssignmentError('invalid_request');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetcher(`${API_BASE}${method === 'GET' ? '/task' : '/action'}`, {
      method, headers: {'X-COO-Task-Token': token, ...(method === 'POST' ? {'Content-Type': 'application/json'} : {})},
      credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', redirect: 'error', signal: controller.signal,
      ...(method === 'POST' ? {body: JSON.stringify(body)} : {}),
    });
    if ([401, 403, 404, 410].includes(response.status)) throw new AssignmentError('inaccessible', response.status);
    let result;
    try { result = await response.json(); } catch { throw new AssignmentError('unconfirmed', response.status); }
    if (response.status === 409 && result?.task) throw new AssignmentError('conflict', 409, validateTask(result.task));
    if (!response.ok || result?.ok !== true) {
      const code = response.status === 400 ? 'invalid_request' : response.status === 429 ? 'rate_limit' : 'unconfirmed';
      throw new AssignmentError(code, response.status);
    }
    return validateTask(result.task);
  } catch (error) {
    if (error instanceof AssignmentError) throw error;
    throw new AssignmentError('unconfirmed');
  } finally { clearTimeout(timeout); }
}

const esc = escapeText;
const initials = name => String(name).trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase();
export function taskMarkup(task, ui = {}) {
  validateTask(task);
  const completed = new Set(task.completed_ids), editable = task.status === 'in_progress' && !ui.busy && !ui.needsRefresh && !ui.preview;
  const disabled = editable ? '' : ' disabled';
  const checklistDisabled = editable && !ui.draftConflict ? '' : ' disabled';
  const comment = ui.comment ?? task.comment ?? '', evidence = ui.evidence ?? task.evidence_url ?? '';
  const hasChecklist = task.progress.total > 0;
  const allDone = task.progress.completed === task.progress.total;
  const canSubmit = editable && !ui.draftConflict && allDone && !!(comment.trim() || safeEvidence(evidence.trim()));
  const openSections = ui.openSections || new Set(task.sections.length ? [task.sections[0].id] : []);
  const sections = task.sections.map((section, index) => {
    const done = section.items.filter(item => completed.has(item.id)).length;
    return `<details class="section" data-section="${esc(section.id)}"${openSections.has(section.id) ? ' open' : ''}><summary><span class="section-index">${String(index + 1).padStart(2, '0')}</span><span class="section-title">${esc(section.title)}</span><span class="section-count">${done} / ${section.items.length}</span><span class="chevron" aria-hidden="true"></span></summary><div class="items">${section.items.map(item => `<label class="item${completed.has(item.id) ? ' checked' : ''}"><input type="checkbox" data-item="${esc(item.id)}"${completed.has(item.id) ? ' checked' : ''}${checklistDisabled}><span>${esc(item.text)}</span></label>`).join('')}</div></details>`;
  }).join('');
  const fresh = task.status === 'assigned', working = task.status === 'in_progress';
  const displayStatus = fresh && task.first_opened_at ? 'opened' : task.status;
  const review = task.status === 'submitted', accepted = task.status === 'done';
  const proof = safeEvidence(task.evidence_url);
  const report = working ? `
    <section class="report-card">
      <h2>Результат работы</h2>
      <label class="report-field"><span>Комментарий</span><textarea id="report-comment" maxlength="8000" rows="3" placeholder="Что сделано и где посмотреть результат"${disabled}>${esc(comment)}</textarea></label>
      <label class="report-field"><span>Ссылка на результат</span><input id="report-evidence" type="url" inputmode="url" maxlength="2048" autocomplete="off" placeholder="https://…" value="${esc(evidence)}"${disabled}></label>
      <div class="report-actions"><button class="button button-quiet" data-action="save"${disabled}>Сохранить комментарий</button></div>
    </section>` : review || accepted ? `
    <section class="report-card">
      ${review ? '<div class="submitted-label">Результат передан руководителю</div>' : ''}
      <h2>${review ? 'Ожидает приёмки' : 'Задача выполнена'}</h2>
      <p>${esc(formatDateTime(task.submitted_at))}</p>
      ${task.comment ? `<div class="submitted-result">${esc(task.comment)}</div>` : ''}
      ${proof ? `<a class="evidence-link" href="${esc(proof)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Посмотреть подтверждение ↗</a>` : ''}
    </section>` : '';
  const instructions = fresh || working ? `
    <details class="instructions"${fresh ? ' open' : ''}>
      <summary>Как выполнить поручение<span class="chevron" aria-hidden="true"></span></summary>
      <ol>
        ${fresh ? '<li>Нажмите «Приступить». Руководитель увидит начало работы.</li>' : ''}
        ${hasChecklist ? '<li>Открывайте разделы и отмечайте готовые пункты. Отметки сохраняются автоматически.</li>' : ''}
        <li>${hasChecklist ? 'Когда все пункты готовы, добавьте' : 'Добавьте'} комментарий или ссылку и нажмите «Передать результат».</li>
      </ol>
    </details>` : '';
  const start = fresh ? `
    <button class="button button-primary start" data-action="start"${ui.busy || ui.needsRefresh || ui.preview ? ' disabled' : ''}>Приступить</button>` : '';
  const submit = working ? `
    <section class="action-bar">
      <div class="action-copy">${allDone ? 'Укажите комментарий или ссылку для проверки.' : 'Отметьте все пункты и добавьте комментарий или ссылку.'}</div>
      <button id="submit-result" class="button button-primary" data-action="submit"${canSubmit ? '' : ' disabled'}>Передать результат</button>
    </section>` : '';
  const notice = ui.notice && ui.noticeKind !== 'success' ? `<div class="notice ${ui.noticeKind === 'error' ? 'error' : ''}" role="${ui.noticeKind === 'error' ? 'alert' : 'status'}">${esc(ui.notice)}${ui.needsRefresh ? '<br><button class="button button-secondary" data-action="refresh">Проверить сохранение</button>' : ''}</div>` : '';
  return `
    <section class="hero">
      <div class="hero-top"><div class="assignee"><span class="avatar" aria-hidden="true">${esc(initials(task.assignee_display))}</span>${esc(task.assignee_display)}</div><span class="status ${esc(displayStatus)}">${STATUSES[displayStatus]}</span></div>
      <h1>${esc(task.title)}</h1>
      <div class="dates"><div><div class="field-label">Срок выполнения</div><div class="date-value">${esc(task.due_label || formatDate(task.due_date) || 'Срок согласуется')}</div></div><div><div class="field-label">Контроль</div><div class="date-value">${esc(formatDate(task.followup_date) || 'Не назначен')}</div></div></div>
    </section>
    ${notice}
    <section class="summary-card">
      <div class="field-label">Ожидаемый результат</div>
      <p class="purpose">${esc(task.purpose)}</p>
      ${task.feedback ? `<p class="revision"><strong>Комментарий руководителя</strong><br>${esc(task.feedback)}</p>` : ''}
      ${instructions}${start}
    </section>
    ${hasChecklist ? `<section class="checklist-card">
      <div class="checklist-heading">
        <div class="section-topline"><h2>Пункты чек-листа</h2><span class="total-count">${task.progress.completed} / ${task.progress.total}</span></div>
        <progress class="progress" max="${Math.max(1, task.progress.total)}" value="${task.progress.completed}" aria-label="Выполненные пункты чек-листа">${task.progress.completed} / ${task.progress.total}</progress>
      </div>
      ${sections}
    </section>` : ''}${report}${submit}`;
}

export function startAssignmentPage(documentObject = document, locationObject = location) {
  const root = documentObject.getElementById('assignment'), connection = documentObject.getElementById('connection');
  const announcement = documentObject.getElementById('announcement'), token = extractToken(locationObject.hash);
  const state = {task: null, busy: false, needsRefresh: false, draftConflict: false, notice: '', noticeKind: '', comment: '', evidence: '', dirty: false, openSections: null, opened: false};
  function connectionStatus(text, status = '') { connection.textContent = text; connection.className = `connection ${status}`; }
  function announce(text) { announcement.textContent = text; }
  function inaccessible() {
    state.task = null; root.setAttribute('aria-busy', 'false'); connectionStatus('Нет доступа', 'error');
    root.innerHTML = '<section class="state-card"><h1>Поручение недоступно</h1><p>Проверьте, что открыли полную ссылку от руководителя. Если доступ был закрыт, запросите новую ссылку.</p></section>';
  }
  function render() {
    if (!state.task) return;
    root.setAttribute('aria-busy', String(state.busy));
    root.innerHTML = taskMarkup(state.task, state);
    connectionStatus(state.busy ? 'Сохраняем' : state.needsRefresh ? 'Нужна проверка' : state.dirty ? 'Не сохранено' : 'Сохранено', state.needsRefresh ? 'error' : state.dirty || state.busy ? '' : 'saved');
  }
  function applyTask(task, keepDraft = false) {
    const changedComment = state.comment !== (state.task?.comment || '');
    const changedEvidence = state.evidence !== (state.task?.evidence_url || '');
    state.task = task;
    if (!state.openSections) state.openSections = new Set(task.sections.length ? [task.sections[0].id] : []);
    if (!keepDraft || task.status !== 'in_progress') { state.comment = task.comment || ''; state.evidence = task.evidence_url || ''; state.dirty = false; }
    else {
      if (!changedComment) state.comment = task.comment || '';
      if (!changedEvidence) state.evidence = task.evidence_url || '';
      state.dirty = state.comment !== (task.comment || '') || state.evidence !== (task.evidence_url || '');
    }
  }
  async function load(refresh = false) {
    if (!token || extractToken(locationObject.hash) !== token) return inaccessible();
    if (state.busy) return;
    state.busy = true; if (state.task) render();
    try {
      const task = await assignmentRequest(token);
      if (extractToken(locationObject.hash) !== token) return inaccessible();
      applyTask(task, refresh && state.dirty);
      state.needsRefresh = false;
      state.draftConflict = state.dirty;
      state.notice = refresh ? (state.dirty ? 'Данные проверены. Текст в форме ещё не сохранён. Проверьте его и нажмите «Сохранить комментарий».' : 'Актуальные данные загружены.') : '';
      state.noticeKind = refresh ? 'success' : '';
      if (!state.opened) {
        state.opened = true;
        // Opening is idempotent and must not slow the first render or replace newer work.
        assignmentRequest(token, 'POST', {action: 'open', version: task.version}).then(opened=>{
          if(extractToken(locationObject.hash)!==token || state.task?.id!==opened.id)return;
          if(opened.first_opened_at&&!state.task.first_opened_at){
            state.task={...state.task,first_opened_at:opened.first_opened_at};
            if(!state.busy&&!state.dirty&&state.task.status==='assigned')render();
          }
        }).catch(()=>{state.opened=false;});
      }
    } catch (error) {
      if (error.code === 'inaccessible') return inaccessible();
      if (state.task) { state.notice = 'Не удалось проверить сохранение. Проверьте соединение и повторите проверку.'; state.noticeKind = 'error'; state.needsRefresh = true; }
      else { connectionStatus('Нет соединения', 'error'); root.innerHTML = '<section class="state-card"><h1>Не удалось загрузить поручение</h1><p>Проверьте соединение с интернетом и попробуйте ещё раз.</p><button class="button button-primary" data-action="refresh">Повторить загрузку</button></section>'; }
    } finally { state.busy = false; root.setAttribute('aria-busy', 'false'); if (state.task) render(); }
  }
  function payload(action, completedIds) {
    const body = {action, version: state.task.version};
    if (action === 'progress' || action === 'submit') {
      const evidence = state.evidence.trim();
      if (evidence && !safeEvidence(evidence)) throw new AssignmentError('invalid_url');
      Object.assign(body, {completed_ids: completedIds || [...state.task.completed_ids], comment: state.comment.trim(), evidence_url: evidence ? safeEvidence(evidence) : null});
    }
    return body;
  }
  async function mutate(action, completedIds) {
    if (extractToken(locationObject.hash) !== token) return inaccessible();
    if (!state.task || state.busy || state.needsRefresh) return;
    let body;
    try { body = payload(action, completedIds); }
    catch { state.notice = 'Укажите полную ссылку, начинающуюся с https:// или http://.'; state.noticeKind = 'error'; render(); return; }
    state.busy = true; state.notice = ''; render();
    try {
      const task = await assignmentRequest(token, 'POST', body);
      if (extractToken(locationObject.hash) !== token) return inaccessible();
      applyTask(task);
      state.draftConflict = false;
      state.notice = action === 'submit' ? 'Результат передан руководителю. Выполнение ожидает приёмки.' : action === 'start' ? 'Вы приступили к работе.' : action === 'progress' ? 'Изменения сохранены.' : '';
      state.noticeKind = 'success'; announce(state.notice);
    } catch (error) {
      if (extractToken(locationObject.hash) !== token) return inaccessible();
      if (error.code === 'inaccessible') return inaccessible();
      if (error.code === 'conflict' && error.task) {
        applyTask(error.task, state.dirty); state.draftConflict = state.dirty;
        state.notice = state.dirty ? 'Поручение изменилось. Ваш текст остался в форме. Проверьте его и явно сохраните перед продолжением работы.' : 'Поручение изменилось. Загружена актуальная версия. Проверьте изменения перед следующим действием.'; state.noticeKind = 'error';
      } else {
        state.needsRefresh = true;
        state.notice = 'Сохранение не подтверждено. Проверьте актуальные данные перед повторным действием.'; state.noticeKind = 'error';
      }
      announce(state.notice);
    } finally { state.busy = false; if (state.task) render(); }
  }
  root.addEventListener('click', event => {
    const control = event.target.closest('[data-action]'); if (!control || control.disabled) return;
    const action = control.dataset.action;
    if (action === 'refresh') { load(true); return; }
    if (action === 'start') mutate('start');
    if (action === 'save') mutate('progress');
    if (action === 'submit') mutate('submit');
  });
  root.addEventListener('change', event => {
    const item = event.target.closest('input[data-item]');
    if (!item || !state.task || state.busy || state.needsRefresh || state.draftConflict || state.task.status !== 'in_progress') return;
    const next = new Set(state.task.completed_ids); item.checked ? next.add(item.dataset.item) : next.delete(item.dataset.item);
    mutate('progress', [...next]);
  });
  root.addEventListener('input', event => {
    if (event.target.id === 'report-comment') state.comment = event.target.value;
    else if (event.target.id === 'report-evidence') state.evidence = event.target.value;
    else return;
    state.dirty = state.comment !== (state.task?.comment || '') || state.evidence !== (state.task?.evidence_url || '');
    connectionStatus(state.dirty ? 'Не сохранено' : 'Сохранено', state.dirty ? '' : 'saved');
    const button = documentObject.getElementById('submit-result');
    if (button) button.disabled = state.busy || state.needsRefresh || state.draftConflict || state.task.progress.completed !== state.task.progress.total || !(state.comment.trim() || safeEvidence(state.evidence.trim()));
  });
  root.addEventListener('toggle', event => {
    const section = event.target;
    if (!section?.dataset?.section || !state.openSections) return;
    section.open ? state.openSections.add(section.dataset.section) : state.openSections.delete(section.dataset.section);
  }, true);
  const pageWindow = documentObject.defaultView || globalThis.window;
  pageWindow?.addEventListener('beforeunload', event => {
    if (!state.task || !state.dirty && !state.busy) return;
    event.preventDefault();
    event.returnValue = true;
  });
  pageWindow?.addEventListener('hashchange', () => {
    if (extractToken(locationObject.hash) === token) return;
    inaccessible();
    locationObject.reload?.();
  });
  load();
  return {state, load};
}
if (typeof document !== 'undefined' && document.getElementById('assignment')) startAssignmentPage();
