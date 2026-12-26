/* Browser storage for a personal workspace; no shared server or authentication.
   The legacy demonstration factory remains available for isolated fixtures. */
(function (root, factory) {
  const exported = factory();
  if (typeof module === 'object' && module.exports) module.exports = exported;
  else {root.createDemoApi = exported.createDemoApi;root.createLocalApi = exported.createLocalApi;}
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCHEMA_VERSION = 1;
  const MAX_SNAPSHOT_SIZE = 4_000_000;
  const COLLECTIONS = ['users', 'goals', 'plans', 'tasks', 'reports', 'kpis', 'audit'];
  const DIRECTIONS = ['marketing', 'support', 'automation', 'cabins', 'operations'];
  const clone = value => JSON.parse(JSON.stringify(value));
  const timestamp = () => new Date().toISOString();
  const today = () => new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());

  function fail(message, status = 400) {const error = new Error(message);error.status = status;throw error;}
  function object(value, label = 'Данные') {if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${label}: ожидается объект.`);return value;}
  function text(value, label, max = 3000, min = 0) {
    if (typeof value !== 'string') fail(`${label}: укажите текст.`);
    const result = value.trim();if (result.length < min || result.length > max) fail(`${label}: допустимо от ${min} до ${max} символов.`);return result;
  }
  function enumValue(value, values, label) {if (!values.includes(value)) fail(`${label}: недопустимое значение.`);return value;}
  function number(value, label, {min = 0, max = Number.MAX_SAFE_INTEGER, integer = false, nullable = false} = {}) {
    if (nullable && value == null) return null;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isSafeInteger(value))) fail(`${label}: некорректное число.`);
    return value;
  }
  const id = (value, label = 'Идентификатор') => number(value, label, {min: 1, integer: true});
  const nullableID = value => value == null ? null : id(value);
  function bool(value, label) {if (![true, false, 0, 1].includes(value)) fail(`${label}: укажите да или нет.`);return Boolean(value);}
  function isoDate(value, label = 'Дата') {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(`${label}: укажите точную дату.`);
    const parsed = new Date(`${value}T12:00:00Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) fail(`${label}: некорректная дата.`);
    return value;
  }
  function isoTimestamp(value) {if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value) || !Number.isFinite(Date.parse(value))) fail('У события неверная дата и время.');return value;}
  function period(payload) {
    const start = isoDate(payload.period_start), end = isoDate(payload.period_end);
    if (end < start) fail('Конец периода не может быть раньше начала.');
    return {period_start: start, period_end: end};
  }
  function month(value) {if (typeof value !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(value)) fail('Укажите месяц в формате ГГГГ-ММ.');return value;}
  function url(value = '') {
    const result = text(value, 'Ссылка', 2000);if (!result) return '';
    let parsed;try {parsed = new URL(result);} catch {fail('Укажите ссылку http или https без пароля.');}
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) fail('Укажите ссылку http или https без пароля.');
    return result;
  }
  function email(value) {const result = text(value, 'Почта', 254, 3).toLowerCase();if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) fail('Укажите корректный адрес почты.');return result;}
  function amount(value, label, maximum = 1_000_000_000_000, nullable = true) {
    const result = number(value, label, {min: 0, max: maximum, nullable});
    return result == null ? null : cents(result) / 100;
  }
  // Decimal-string rounding avoids treating e.g. 1.005 as 1.00 rubles.
  function cents(value) {
    const [mantissa, exponent = '0'] = String(value).toLowerCase().split('e');
    const parts = mantissa.split('.');const digits = BigInt(parts.join(''));
    const shift = Number(exponent) - (parts[1]?.length || 0) + 2;
    if (shift >= 0) return Number(digits * (10n ** BigInt(shift)));
    const divisor = 10n ** BigInt(-shift);
    return Number(digits / divisor + ((digits % divisor) * 2n >= divisor ? 1n : 0n));
  }
  function rounded(value) {return Math.round((value + Number.EPSILON) * 100) / 100;}
  function goalFields(value) {
    object(value);
    return {...period(value), title: text(value.title, 'Название', 200, 1), outcome: text(value.outcome, 'Результат', 3000, 1), direction: enumValue(value.direction, DIRECTIONS, 'Направление'), measure: text(value.measure, 'Показатель', 300, 1), baseline: number(value.baseline, 'Исходное значение', {min: -1e15, max: 1e15, nullable: true}), target: number(value.target, 'Целевое значение', {min: -1e15, max: 1e15, nullable: true}), unit: text(value.unit ?? '', 'Единица измерения', 60), authority: text(value.authority ?? '', 'Полномочия', 3000)};
  }
  function taskFields(value, proposed = false) {
    object(value);
    return {...(proposed && value.id != null ? {id: id(value.id)} : {}), title: text(value.title, 'Название задачи', 200, 1), expected_result: text(value.expected_result, 'Ожидаемый результат', 3000, 1), due_date: isoDate(value.due_date), priority: enumValue(value.priority ?? 'normal', ['normal', 'high'], 'Приоритет')};
  }
  function kpiPlanFields(value) {
    object(value);
    const planned = number(value.planned_quotes, 'План КП', {min: 1, max: 1_000_000, integer: true, nullable: true});
    const limit = number(value.cost_limit, 'Ориентир стоимости', {min: Number.MIN_VALUE, max: 1_000_000_000, nullable: true});
    return {planned_quotes: planned, cost_limit: limit == null ? null : cents(limit) / 100};
  }
  function calculateKpi(k) {
    const n = k.actual_quotes, p = k.planned_quotes, c = k.actual_cost == null ? null : cents(k.actual_cost), limit = k.cost_limit == null ? null : cents(k.cost_limit);
    const out = {cost_per_quote: null, completion_percent: null, savings: null, estimated_bonus: null, awarded_bonus: null, eligible: false, reason: ''};
    if (n != null && c != null && n > 0) out.cost_per_quote = Math.round(c / n) / 100;
    if (n != null && p > 0) out.completion_percent = rounded(n * 100 / p);
    const savingCents = n != null && c != null && limit != null ? Math.max(0, limit * n - c) : null;
    if (savingCents != null) out.savings = savingCents / 100;
    if (k.direction !== 'cabins') {out.reason = 'По опалубке условия мотивации ещё не установлены.';return out;}
    if (!p || k.status === 'draft') {out.reason = 'Расчёт премии недоступен: не утверждён план КП.';return out;}
    if (n == null || c == null || limit == null) {out.reason = 'Для расчёта нужны количество КП, расходы и ориентир стоимости.';return out;}
    if (n === 0) {out.estimated_bonus = 0;out.reason = 'Нет учтённых КП. Стоимость КП не рассчитана, премия равна нулю.';}
    else if (n < p) {out.estimated_bonus = 0;out.reason = 'План количества КП не выполнен. Премия равна нулю.';}
    else if (!k.quality_confirmed) {out.estimated_bonus = 0;out.reason = 'Соответствие КП правилам качества не подтверждено.';}
    else {
      out.estimated_bonus = Math.floor((savingCents + 5) / 10) / 100;
      out.eligible = Boolean(k.fact_verified && savingCents > 0);
      out.reason = !k.fact_verified ? 'Предварительный расчёт. Факт ожидает проверки руководителем.' : savingCents === 0 ? 'Положительной экономии нет. Премия равна нулю.' : 'Условия выполнены. До закрытия месяца расчёт предварительный.';
    }
    if (k.status === 'closed' && k.fact_verified) {out.awarded_bonus = out.estimated_bonus;if (out.eligible) out.reason = 'Месяц закрыт. Итоговая премия зафиксирована.';}
    return out;
  }

  function normalizeData(input, {localMode = false} = {}) {
    object(input, 'Набор данных');const out = {};
    for (const key of COLLECTIONS) {const rows = input[key] ?? [];if (!Array.isArray(rows) || rows.length > 20000) fail(`Раздел «${key}» имеет неверный формат или слишком велик.`);out[key] = rows;}
    out.users = out.users.map(u => ({id: id(u.id), name: text(u.name, 'Имя', 120, 1), position: text(u.position ?? '', 'Должность', 300), email: email(u.email), role: enumValue(u.role, ['manager', 'employee'], 'Роль'), active: bool(u.active ?? true, 'Доступ') ? 1 : 0, created_at: u.created_at || timestamp()}));
    if (!out.users.some(u => u.role === 'manager' && u.active)) fail('В рабочем пространстве должен быть активный руководитель.');
    if (new Set(out.users.map(u => u.email)).size !== out.users.length) fail('Почта сотрудников не должна повторяться.');
    const versions = row => ({version: id(row.version ?? 1, 'Версия'), created_at: isoTimestamp(row.created_at || timestamp()), updated_at: isoTimestamp(row.updated_at || row.created_at || timestamp())});
    out.goals = out.goals.map(g => ({id: id(g.id), ...goalFields(g), ...versions(g)}));
    out.plans = out.plans.map(p => {
      const proposed = p.proposed_tasks == null ? null : p.proposed_tasks;
      if (proposed != null && (!Array.isArray(proposed) || !proposed.length || proposed.length > 100)) fail('Предложенная версия плана должна содержать от 1 до 100 задач.');
      const proposalPeriod = proposed ? period({period_start: p.proposed_period_start, period_end: p.proposed_period_end}) : null;
      return {id: id(p.id), title: text(p.title, 'Название плана', 200, 1), assignee_id: id(p.assignee_id), goal_id: nullableID(p.goal_id), direction: enumValue(p.direction, DIRECTIONS, 'Направление'), ...period(p), status: enumValue(p.status ?? 'draft', ['draft', 'approved', 'closed'], 'Статус плана'), revision: id(p.revision ?? 1, 'Версия плана'), change_reason: text(p.change_reason ?? '', 'Причина изменения', 2000), proposed_tasks: proposed?.map(t => taskFields(t, true)) ?? null, proposed_title: proposed ? text(p.proposed_title, 'Название новой версии', 200, 1) : null, proposed_period_start: proposalPeriod?.period_start ?? null, proposed_period_end: proposalPeriod?.period_end ?? null, created_at: p.created_at || timestamp(), updated_at: p.updated_at || timestamp()};
    });
    out.tasks = out.tasks.map(t => ({id: id(t.id), plan_id: id(t.plan_id), assignee_id: id(t.assignee_id), ...taskFields(t), status: enumValue(t.status ?? 'planned', ['planned', 'in_progress', 'submitted', 'accepted', 'returned'], 'Статус задачи'), review_note: text(t.review_note ?? '', 'Замечание', 3000), ...versions(t)}));
    out.reports = out.reports.map(r => ({id: id(r.id), task_id: id(r.task_id), author_id: id(r.author_id), text: text(r.text, 'Отчёт', 10000, 3), evidence_url: url(r.evidence_url ?? ''), status: enumValue(r.status ?? 'submitted', ['submitted', 'accepted', 'returned'], 'Статус отчёта'), review_comment: text(r.review_comment ?? '', 'Комментарий', 3000), reviewed_by: nullableID(r.reviewed_by), created_at: r.created_at || timestamp(), reviewed_at: r.reviewed_at || null}));
    out.kpis = out.kpis.map(k => ({id: id(k.id), assignee_id: id(k.assignee_id), direction: enumValue(k.direction, ['cabins', 'formwork'], 'Направление показателя'), period: month(k.period), ...kpiPlanFields(k), status: enumValue(k.status ?? 'draft', ['draft', 'approved', 'closed'], 'Статус показателя'), actual_quotes: number(k.actual_quotes, 'Факт КП', {min: 0, max: 1_000_000, integer: true, nullable: true}), actual_cost: amount(k.actual_cost, 'Расходы'), quality_confirmed: bool(k.quality_confirmed ?? false, 'Качество КП'), fact_verified: bool(k.fact_verified ?? false, 'Подтверждение факта'), ...versions(k)}));
    out.audit = out.audit.map(a => ({id: id(a.id), actor_id: nullableID(a.actor_id), actor_name: text(a.actor_name ?? 'Рабочее пространство', 'Автор события', 120), action: text(a.action, 'Действие', 200, 1), entity_type: text(a.entity_type ?? '', 'Тип события', 30), entity_id: nullableID(a.entity_id), detail: typeof a.detail === 'string' ? text(a.detail, 'Детали события', 200000) : JSON.stringify(a.detail ?? ''), created_at: a.created_at || timestamp()}));
    for (const key of COLLECTIONS) {
      if (new Set(out[key].map(r => r.id)).size !== out[key].length) fail(`В разделе «${key}» повторяются идентификаторы.`);
      for (const item of out[key]) {if (item.created_at) isoTimestamp(item.created_at);if (item.updated_at) isoTimestamp(item.updated_at);if (item.reviewed_at) isoTimestamp(item.reviewed_at);}
    }
    const has = (key, value) => out[key].some(row => row.id === value);
    for (const p of out.plans) {
      if (!has('users', p.assignee_id) || (p.goal_id != null && !has('goals', p.goal_id))) fail('У плана нет существующего сотрудника или обязательства.');
      if (p.proposed_tasks) {
        const ids = p.proposed_tasks.filter(t => t.id != null).map(t => t.id);
        if (new Set(ids).size !== ids.length || ids.some(i => !out.tasks.some(t => t.id === i && t.plan_id === p.id))) fail('В новой версии плана есть чужие или повторные задачи.');
        if (p.proposed_tasks.some(t => t.due_date < p.proposed_period_start || t.due_date > p.proposed_period_end)) fail('Срок новой задачи находится вне периода плана.');
      }
    }
    for (const t of out.tasks) {const p = out.plans.find(p => p.id === t.plan_id);if (!p || t.assignee_id !== p.assignee_id || t.due_date < p.period_start || t.due_date > p.period_end) fail('У задачи неверный план, сотрудник или срок.');}
    for (const r of out.reports) if (!has('tasks', r.task_id) || !has('users', r.author_id) || (r.reviewed_by != null && !has('users', r.reviewed_by))) fail('У отчёта неверная задача или автор.');
    if (new Set(out.kpis.map(k => `${k.assignee_id}/${k.direction}/${k.period}`)).size !== out.kpis.length) fail('Показатель сотрудника по направлению и месяцу не должен повторяться.');
    for (const k of out.kpis) {
      if (!has('users', k.assignee_id)) fail('У показателя нет существующего сотрудника.');
      if (k.status !== 'draft' && (!k.planned_quotes || (k.direction === 'cabins' && !k.cost_limit))) fail('У утверждённого показателя должен быть план КП и норматив по бытовкам.');
      if (k.fact_verified && (k.actual_quotes == null || k.actual_cost == null)) fail('Подтверждённый факт не может быть пустым.');
      if (k.status === 'closed' && !k.fact_verified) fail('Закрытый показатель должен содержать подтверждённый факт.');
    }
    const selected = input.selected_user_id ?? input.user?.id;
    out.selected_user_id = !localMode && out.users.some(u => u.id === selected && u.active) ? selected : out.users.find(u => u.role === 'manager' && u.active).id;
    out.next_ids = {};
    for (const key of COLLECTIONS) {
      const minimum = out[key].reduce((max, r) => Math.max(max, r.id), 0) + 1;
      out.next_ids[key] = input.next_ids?.[key] == null ? minimum : number(input.next_ids[key], 'Следующий идентификатор', {min: minimum, integer: true});
    }
    out.today = localMode || input.today == null ? today() : isoDate(input.today, 'Дата');
    out.demo_mode = !localMode;
    if (localMode) out.local_mode = true;
    return out;
  }

  function createBrowserApi({initialData, storageKey, localMode = false} = {}) {
    if (!initialData) fail('Не задано начальное рабочее пространство.');
    text(storageKey, 'Ключ хранилища', 200, 5);
    const seed = normalizeData(clone(initialData), {localMode});let data = clone(seed);let storage = null;
    try {storage = globalThis.localStorage || null;} catch {storage = null;}
    if (storage) {
      let existing;try {existing = storage.getItem(storageKey);} catch {storage = null;}
      if (existing) {
        let parsed;try {parsed = JSON.parse(existing);} catch {fail('Сохранённые данные повреждены. Сохраните копию хранилища перед восстановлением.');}
        data = fromSnapshot(parsed);
      }
    }
    function currentDay() {return localMode ? today() : data.today;}
    function snapshot() {const output = clone(data);if (localMode) output.today = currentDay();return {schema_version: SCHEMA_VERSION, exported_at: timestamp(), data: output};}
    function fromSnapshot(value) {
      object(value, 'Файл данных');
      if (value.schema_version !== SCHEMA_VERSION) fail('Версия файла данных не поддерживается.');
      let size;try {size = JSON.stringify(value).length;} catch {fail('Не удалось прочитать файл данных.');}
      if (size > MAX_SNAPSHOT_SIZE) fail('Файл данных слишком велик.');
      return normalizeData(value.data, {localMode});
    }
    function persist() {
      const encoded = JSON.stringify(snapshot());
      if (encoded.length > MAX_SNAPSHOT_SIZE) fail('Достигнут лимит локального хранилища. Сохраните копию данных для переноса в общее хранилище.');
      if (!storage) fail('Хранилище браузера недоступно. Изменения не сохранены. Разрешите локальное хранение для этой страницы.');
      try {storage.setItem(storageKey, encoded);} catch {fail('Браузер не смог сохранить изменения. Они не применены. Экспортируйте данные и проверьте доступное место.');}
    }
    function transaction(fn) {const before = clone(data);try {const result = fn();persist();return clone(result);} catch (error) {data = before;throw error;}}
    function actor() {const user = data.users.find(u => u.id === data.selected_user_id && u.active);if (!user) fail('Выберите действующего сотрудника.', 401);return user;}
    function requireManager() {if (actor().role !== 'manager') fail('Это действие доступно руководителю.', 403);}
    function row(collection, itemId) {const value = data[collection].find(r => r.id === Number(itemId));if (!value) fail('Запись не найдена.', 404);return value;}
    function activeUser(itemId) {const user = row('users', itemId);if (!user.active) fail('Сотрудник отключён.');return user;}
    function access(item) {if (actor().role !== 'manager' && item.assignee_id !== actor().id) fail('Запись не найдена.', 404);}
    function version(item, expected, key = 'version') {id(expected, 'Версия');if (item[key] !== expected) fail('Данные уже изменились. Обновите представление и повторите действие.', 409);}
    function nextId(collection) {const result = data.next_ids[collection];data.next_ids[collection]++;return result;}
    function touch(item, key = 'version') {item[key]++;item.updated_at = timestamp();}
    function record(action, entity_type, entity_id, detail = '') {const user = actor();data.audit.push({id: nextId('audit'), actor_id: user.id, actor_name: user.name, action, entity_type, entity_id, detail: typeof detail === 'string' ? detail : JSON.stringify(detail), created_at: timestamp()});}
    function addTask(plan, fields) {const item = {id: nextId('tasks'), plan_id: plan.id, assignee_id: plan.assignee_id, ...fields, status: 'planned', version: 1, review_note: '', created_at: timestamp(), updated_at: timestamp()};delete item.latest_report;data.tasks.push(item);return item;}
    function kpiOutput(k) {return {...clone(k), calculation: calculateKpi(k)};}
    const normalizedPersonText = value => value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('ru');
    function assigneePeople(payload) {
      object(payload, 'Список ответственных');
      if (payload.schema_version !== 1 || payload.type !== 'coo-assignees') fail('Нужен файл списка ответственных поддерживаемой версии.');
      if (!Array.isArray(payload.people) || !payload.people.length || payload.people.length > 200) fail('В списке должно быть от 1 до 200 ответственных.');
      return payload.people.map(person => {
        object(person, 'Ответственный');
        return {name: text(person.name, 'Имя', 120, 1).replace(/\s+/g, ' '), position: text(person.position ?? '', 'Должность', 300).replace(/\s+/g, ' ')};
      });
    }
    function previewAssignees(payload) {
      requireManager();
      const people = assigneePeople(payload), result = {total: people.length, additions: [], matches: [], conflicts: [], can_import: true};
      const seen = new Map();
      for (const person of people) {
        const name = normalizedPersonText(person.name), position = normalizedPersonText(person.position);
        const earlier = seen.get(name);
        if (earlier) {
          if (earlier.position === position) result.matches.push({...person, id: earlier.id ?? null, source: 'file'});
          else result.conflicts.push({...person, reason: 'В файле для одного имени указаны разные должности.', existing: [{name: earlier.name, position: earlier.originalPosition}]});
          continue;
        }
        const existing = data.users.filter(user => normalizedPersonText(user.name) === name);
        seen.set(name, {name: person.name, position, originalPosition: person.position, id: existing.length === 1 ? existing[0].id : null});
        if (!existing.length) {result.additions.push(person);continue;}
        const publicExisting = existing.map(user => ({id: user.id, name: user.name, position: user.position || '', active: user.active}));
        if (existing.length === 1 && existing[0].active && normalizedPersonText(existing[0].position || '') === position) {
          result.matches.push({...person, id: existing[0].id, source: 'workspace'});continue;
        }
        const reason = existing.length > 1 ? 'В списке уже есть несколько записей с этим именем.' : !existing[0].active ? 'Запись с этим именем отключена. Она не будет восстановлена автоматически.' : 'Имя совпадает, но должность отличается. Существующая запись не будет изменена.';
        result.conflicts.push({...person, reason, existing: publicExisting});
      }
      result.can_import = result.conflicts.length === 0;
      return clone(result);
    }
    function newLocalEmail(userId) {
      let suffix = 0, address = `employee-${userId}@workspace.invalid`;
      while (data.users.some(user => user.email === address)) address = `employee-${userId}-${++suffix}@workspace.invalid`;
      return address;
    }
    function importAssignees(payload) {
      const preview = previewAssignees(payload);
      if (!preview.can_import) fail('В списке есть совпадающие имена с разными данными. Уточните список перед загрузкой; текущие записи не изменены.', 409);
      if (!preview.additions.length) return {added: [], matched: preview.matches, added_count: 0, matched_count: preview.matches.length};
      return transaction(() => {
        const added = preview.additions.map(person => {
          const userId = nextId('users');
          const user = {id: userId, name: person.name, position: person.position, email: newLocalEmail(userId), role: 'employee', active: 1, created_at: timestamp()};
          data.users.push(user);record('Добавлен ответственный', 'user', user.id, {name: user.name, position: user.position});return clone(user);
        });
        return {added, matched: preview.matches, added_count: added.length, matched_count: preview.matches.length};
      });
    }
    function bootstrap() {
      const user = actor(), isManager = user.role === 'manager';
      const plans = data.plans.filter(p => isManager || (p.assignee_id === user.id && ['approved', 'closed'].includes(p.status))).map(p => {
        const result = clone(p);if (!isManager) {result.proposed_tasks = result.proposed_title = result.proposed_period_start = result.proposed_period_end = null;result.change_reason = '';}
        return result;
      });
      const planIDs = new Set(plans.map(p => p.id));
      const tasks = data.tasks.filter(t => planIDs.has(t.plan_id)).map(t => ({...clone(t), latest_report: clone(data.reports.filter(r => r.task_id === t.id).sort((a,b) => b.id-a.id)[0] || null)}));
      const taskIDs = new Set(tasks.map(t => t.id)), goalIDs = new Set(plans.map(p => p.goal_id));
      return {user: clone(user), users: clone(isManager ? data.users : [user]), goals: clone(data.goals.filter(g => isManager || goalIDs.has(g.id))), plans, tasks, reports: clone(data.reports.filter(r => taskIDs.has(r.task_id))), kpis: data.kpis.filter(k => isManager || k.assignee_id === user.id).map(kpiOutput), audit: clone(isManager ? data.audit.slice(-200).reverse() : []), today: currentDay(), demo_mode: !localMode, demo_local: !localMode, local_mode: localMode, local_storage: storage ? 'browser' : 'unavailable', demo_storage: storage ? 'browser' : 'unavailable', local_notice: storage ? 'Данные сохраняются в этом браузере. Для переноса используйте сохранённую копию.' : 'Хранилище браузера недоступно. Сохранение изменений заблокировано.', demo_notice: storage ? 'Данные сохраняются только в этом браузере. Просмотр сотрудника не является входом в систему.' : 'Хранилище браузера недоступно. Данные можно посмотреть; сохранение изменений заблокировано.'};
    }
    function validateProposal(plan, tasks, start, end) {
      if (!Array.isArray(tasks) || !tasks.length || tasks.length > 100) fail('В плане должно быть от 1 до 100 задач.');
      const proposed = tasks.map(t => taskFields(t, true)), current = data.tasks.filter(t => t.plan_id === plan.id);
      const ids = proposed.filter(t => t.id != null).map(t => t.id);
      if (new Set(ids).size !== ids.length || ids.some(i => !current.some(t => t.id === i))) fail('В предложении есть повторная или чужая задача.');
      if (proposed.some(t => t.due_date < start || t.due_date > end)) fail('Срок каждой задачи должен находиться внутри периода плана.');
      for (const task of current) {
        if (data.reports.some(r => r.task_id === task.id)) {
          const replacement = proposed.find(t => t.id === task.id);
          if (!replacement || ['title','expected_result','due_date','priority'].some(k => replacement[k] !== task[k])) fail('Задачу с отчётом нельзя удалить или изменить. Сохраните её и добавьте новую.', 409);
        }
      }
      return proposed;
    }
    function actionableTask(itemId, expectedVersion) {const t = row('tasks', itemId);access(t);version(t, expectedVersion);if (row('plans', t.plan_id).status !== 'approved') fail('Работа доступна только по утверждённому открытому плану.', 409);return t;}

    async function request(path, {method = 'GET', body} = {}) {
      method = method.toUpperCase();const pathname = String(path).replace(/^\/api(?=\/)/, '').split('?')[0];const payload = body ?? {};
      if (method === 'GET') {
        if (pathname === '/health') return {status: 'ok', demo_mode: !localMode, local_mode: localMode};
        if (pathname === '/auth/me') return {user: clone(actor()), csrf_token: '', demo_mode: !localMode, local_mode: localMode};
        if (pathname === '/bootstrap') return bootstrap();
        if (pathname === '/invites/info') fail('Приглашения доступны после подключения общей базы и отдельных учётных записей.');
        fail('Раздел не найден.', 404);
      }
      object(payload);
      if (method === 'POST' && pathname === '/assignees/preview') return previewAssignees(payload);
      if (method === 'POST' && pathname === '/assignees/import') return importAssignees(payload);
      if (pathname === '/auth/login' || pathname === '/auth/accept-invite') fail('В личном рабочем пространстве вход по паролю не настроен.');
      if (pathname === '/auth/logout') return {ok: true, demo_mode: !localMode, local_mode: localMode};
      return transaction(() => {
        let match;
        if (method === 'POST' && pathname === '/goals') {
          requireManager();const item = {id: nextId('goals'), ...goalFields(payload), version: 1, created_at: timestamp(), updated_at: timestamp()};data.goals.push(item);record('Создано обязательство', 'goal', item.id, item);return item;
        }
        if (method === 'PUT' && (match = pathname.match(/^\/goals\/(\d+)$/))) {
          requireManager();const item = row('goals', match[1]);version(item, payload.version);const before = clone(item);Object.assign(item, goalFields(payload));touch(item);record('Изменено обязательство', 'goal', item.id, {before, after: item});return item;
        }
        if (method === 'POST' && pathname === '/plans') {
          requireManager();activeUser(id(payload.assignee_id));const goal = nullableID(payload.goal_id);if (goal != null) row('goals', goal);
          const item = {id: nextId('plans'), title: text(payload.title, 'Название плана', 200, 1), assignee_id: payload.assignee_id, goal_id: goal, direction: enumValue(payload.direction, DIRECTIONS, 'Направление'), ...period(payload), status: 'draft', revision: 1, proposed_tasks: null, proposed_title: null, proposed_period_start: null, proposed_period_end: null, change_reason: '', created_at: timestamp(), updated_at: timestamp()};data.plans.push(item);record('Создан черновик плана', 'plan', item.id, item);return item;
        }
        if (method === 'POST' && (match = pathname.match(/^\/plans\/(\d+)\/(revise|approve|close)$/))) {
          requireManager();const plan = row('plans', match[1]);version(plan, payload.revision, 'revision');const action = match[2];
          if (plan.status === 'closed') fail('Закрытый план не редактируется.', 409);
          if (action === 'revise') {
            const dates = period(payload), proposed = validateProposal(plan, payload.tasks, dates.period_start, dates.period_end);
            Object.assign(plan, {proposed_title: text(payload.title, 'Название плана', 200, 1), proposed_period_start: dates.period_start, proposed_period_end: dates.period_end, proposed_tasks: proposed, change_reason: text(payload.change_reason, 'Причина изменения', 2000, 3)});touch(plan, 'revision');record('Предложено изменение плана', 'plan', plan.id, payload);return plan;
          }
          if (action === 'approve') {
            if (plan.status === 'approved' && !plan.proposed_tasks) fail('Нет новой версии для утверждения.', 409);
            const before = clone(plan), beforeTasks = clone(data.tasks.filter(t => t.plan_id === plan.id));
            if (plan.proposed_tasks) {
              const proposal = validateProposal(plan, plan.proposed_tasks, plan.proposed_period_start, plan.proposed_period_end), kept = new Set(proposal.map(t => t.id));
              data.tasks = data.tasks.filter(t => t.plan_id !== plan.id || kept.has(t.id));
              for (const proposed of proposal) {
                if (!proposed.id) addTask(plan, proposed);
                else {const t = row('tasks', proposed.id);if (['title','expected_result','due_date','priority'].some(k => t[k] !== proposed[k])) {Object.assign(t, taskFields(proposed));touch(t);}}
              }
              Object.assign(plan, {title: plan.proposed_title, period_start: plan.proposed_period_start, period_end: plan.proposed_period_end});
            } else if (!beforeTasks.length) fail('Перед утверждением добавьте задачи.');
            Object.assign(plan, {status: 'approved', proposed_tasks: null, proposed_title: null, proposed_period_start: null, proposed_period_end: null, change_reason: ''});touch(plan, 'revision');record('Утверждена версия плана', 'plan', plan.id, {before, before_tasks: beforeTasks, after: plan, after_tasks: data.tasks.filter(t => t.plan_id === plan.id)});return plan;
          }
          if (plan.status !== 'approved' || plan.proposed_tasks) fail('Закрыть можно утверждённый план без ожидающих изменений.', 409);
          const tasks = data.tasks.filter(t => t.plan_id === plan.id);if (!tasks.length || tasks.some(t => t.status !== 'accepted')) fail('Сначала примите результаты всех задач.', 409);
          plan.status = 'closed';touch(plan, 'revision');record('Закрыт план', 'plan', plan.id, plan.title);return plan;
        }
        if (method === 'POST' && pathname === '/tasks') {
          requireManager();const plan = row('plans', id(payload.plan_id));
          if (plan.status !== 'draft' || plan.proposed_tasks) fail('Добавьте задачу через новую версию плана или измените предложенный набор задач.', 409);
          const fields = taskFields(payload);if (fields.due_date < plan.period_start || fields.due_date > plan.period_end) fail('Срок задачи должен находиться внутри периода плана.');
          const task = addTask(plan, fields);touch(plan, 'revision');record('Добавлена задача', 'task', task.id, task);return task;
        }
        if (method === 'POST' && (match = pathname.match(/^\/tasks\/(\d+)\/(start|report)$/))) {
          const task = actionableTask(match[1], payload.version);
          if (match[2] === 'start') {if (!['planned','returned'].includes(task.status)) fail('Задача уже находится на другом этапе.', 409);task.status = 'in_progress';touch(task);record('Задача взята в работу', 'task', task.id, task.title);return task;}
          if (!['planned','in_progress','returned'].includes(task.status)) fail('Сначала дождитесь проверки текущего отчёта.', 409);
          const report = {id: nextId('reports'), task_id: task.id, author_id: actor().id, text: text(payload.text, 'Отчёт', 10000, 3), evidence_url: url(payload.evidence_url ?? ''), status: 'submitted', review_comment: '', reviewed_by: null, reviewed_at: null, created_at: timestamp()};data.reports.push(report);task.status = 'submitted';task.review_note = '';touch(task);record('Результат отправлен на проверку', 'task', task.id, {report_id: report.id});return report;
        }
        if (method === 'POST' && (match = pathname.match(/^\/reports\/(\d+)\/review$/))) {
          requireManager();const report = row('reports', match[1]), task = row('tasks', report.task_id);version(task, payload.task_version);
          const decision = enumValue(payload.decision, ['accepted','returned'], 'Решение'), comment = text(payload.comment ?? '', 'Комментарий', 3000, decision === 'returned' ? 1 : 0);
          const latest = data.reports.filter(r => r.task_id === task.id).sort((a,b) => b.id-a.id)[0];if (report.status !== 'submitted' || task.status !== 'submitted' || latest.id !== report.id) fail('Этот отчёт уже проверен или заменён новым.', 409);
          Object.assign(report, {status: decision, review_comment: comment, reviewed_by: actor().id, reviewed_at: timestamp()});task.status = decision;task.review_note = comment;touch(task);record(decision === 'accepted' ? 'Результат принят' : 'Результат возвращён', 'task', task.id, {report_id: report.id, comment});return report;
        }
        if (method === 'POST' && pathname === '/kpis') {
          requireManager();activeUser(id(payload.assignee_id));const direction = enumValue(payload.direction, ['cabins','formwork'], 'Направление'), periodValue = month(payload.period);
          if (data.kpis.some(k => k.assignee_id === payload.assignee_id && k.direction === direction && k.period === periodValue)) fail('Показатель сотрудника по этому направлению и месяцу уже существует.', 409);
          const fields = kpiPlanFields({...payload, cost_limit: Object.hasOwn(payload, 'cost_limit') ? payload.cost_limit : 3500});
          const item = {id: nextId('kpis'), assignee_id: payload.assignee_id, direction, period: periodValue, ...fields, status: 'draft', actual_quotes: null, actual_cost: null, quality_confirmed: false, fact_verified: false, version: 1, created_at: timestamp(), updated_at: timestamp()};data.kpis.push(item);record('Создан план показателя', 'kpi', item.id, item);return kpiOutput(item);
        }
        if ((method === 'POST' || method === 'PUT') && (match = pathname.match(/^\/kpis\/(\d+)\/(plan|approve|fact|verify|close)$/))) {
          const item = row('kpis', match[1]), action = match[2];if (action === 'fact') access(item);else requireManager();version(item, payload.version);
          if ((action === 'plan' && method !== 'PUT') || (action !== 'plan' && method !== 'POST')) fail('Недопустимый способ изменения показателя.', 405);
          const before = clone(item);
          if (action === 'plan') {if (item.status !== 'draft') fail('Утверждённый норматив нельзя переписать. Зафиксируйте условия для следующего периода.', 409);Object.assign(item, kpiPlanFields(payload));touch(item);record('Изменён черновик показателя', 'kpi', item.id, {before, after: item});return kpiOutput(item);}
          if (action === 'approve') {if (item.status !== 'draft') fail('План показателя уже утверждён.', 409);if (!item.planned_quotes || (item.direction === 'cabins' && !item.cost_limit)) fail('Задайте план КП; по бытовкам также нужен ориентир стоимости.');item.status = 'approved';touch(item);record('Утверждён план показателя', 'kpi', item.id, item);return kpiOutput(item);}
          if (action === 'fact') {if (item.status === 'closed') fail('Месяц закрыт. Факт не редактируется.', 409);Object.assign(item, {actual_quotes: number(payload.actual_quotes, 'Факт КП', {min: 0, max: 1_000_000, integer: true}), actual_cost: amount(payload.actual_cost, 'Расходы', 1_000_000_000_000, false), quality_confirmed: bool(payload.quality_confirmed ?? false, 'Качество КП'), fact_verified: false});touch(item);record('Представлен факт показателя', 'kpi', item.id, {before, reported: payload});return kpiOutput(item);}
          if (action === 'verify') {if (item.status !== 'approved' || item.actual_quotes == null || item.actual_cost == null) fail('Нужны утверждённый план и заполненный факт.', 409);item.fact_verified = true;touch(item);record('Факт показателя подтверждён', 'kpi', item.id, item);return kpiOutput(item);}
          if (item.status !== 'approved' || !item.fact_verified) fail('Для закрытия нужны утверждённый план и проверенный факт.', 409);
          if (item.period >= currentDay().slice(0,7)) fail('Месяц ещё не завершён. Пока доступен предварительный расчёт.', 409);
          item.status = 'closed';touch(item);const result = kpiOutput(item);record('Закрыт месяц показателя', 'kpi', item.id, result);return result;
        }
        if (method === 'POST' && pathname === '/invites') {
          requireManager();const name = text(payload.name, 'Имя', 120, 1), address = localMode && (payload.email == null || payload.email === '') ? `employee-${data.next_ids.users}@workspace.invalid` : email(payload.email);if (data.users.some(u => u.email === address)) fail('Сотрудник с этой почтой уже существует.', 409);
          const user = {id: nextId('users'), name, position: text(payload.position ?? '', 'Должность', 300), email: address, role: 'employee', active: 1, created_at: timestamp()};data.users.push(user);record('Добавлен сотрудник', 'user', user.id, name);
          return {user: clone(user), invite_url: '', expires_at: null, demo_only: !localMode, local_only: localMode, notice: 'Создана запись сотрудника для назначения планов и контроля результатов. Ссылка для входа с другого устройства появится после подключения общей базы и отдельных учётных записей.'};
        }
        if (method === 'POST' && (match = pathname.match(/^\/users\/(\d+)\/disable$/))) {requireManager();const user = row('users', match[1]);if (user.role === 'manager') fail('Руководителя рабочего пространства отключить нельзя.', 403);user.active = 0;record('Доступ сотрудника отключён', 'user', user.id, user.name);return {ok: true};}
        fail('Действие не найдено.', 404);
      });
    }
    function legacyRaw() {
      if (!localMode || !storage || storageKey === 'daya-coo-demo-v1') return null;
      try {return storage.getItem('daya-coo-demo-v1');} catch {return null;}
    }
    return {
      request,
      getData: bootstrap,
      exportData: snapshot,
      previewAssignees,
      importAssignees,
      hasLegacyData() {return Boolean(legacyRaw());},
      exportLegacyData() {
        const raw = legacyRaw();if (!raw) fail('Прежняя сохранённая копия не найдена.');
        let value;try {value = JSON.parse(raw);} catch {fail('Прежняя копия повреждена. Она сохранена в браузере без изменений.');}
        // Validate without normalizing or rewriting the original backup.
        fromSnapshot(value);return clone(value);
      },
      importData(value) {const imported = fromSnapshot(value);return transaction(() => {data = imported;return bootstrap();});},
      reset() {return transaction(() => {data = clone(seed);return bootstrap();});},
      setRole(selection) {
        const role = typeof selection === 'string' ? selection : object(selection).role;
        enumValue(role, ['manager','employee'], 'Роль');const selectedId = typeof selection === 'object' ? selection.userId : null;
        const user = data.users.find(u => u.active && u.role === role && (selectedId == null || u.id === selectedId));
        if (!user) fail('Нет действующего сотрудника для выбранной роли.');
        return transaction(() => {data.selected_user_id = user.id;return bootstrap();});
      }
    };
  }
  function createDemoApi(options = {}) {return createBrowserApi({...options, storageKey: options.storageKey || 'daya-coo-demo-v1', localMode: false});}
  function createLocalApi(options = {}) {return createBrowserApi({...options, storageKey: options.storageKey || 'daya-coo-workspace-v1', localMode: true});}
  return {createDemoApi, createLocalApi};
});
