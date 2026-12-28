(() => {
  'use strict';
  // A subscription belongs to this browser installation. The server owns its preferences.
  const groups = [
    ['Мой день', [
      ['morning', 'Утренняя сводка', '08:00'],
      ['day', 'За сутки до встречи'],
      ['soon', 'В день встречи'],
      ['control', 'Контроль поручений', 'В указанное время']
    ]],
    ['Команда и проекты', [
      ['opened', 'Сотрудник открыл поручение'],
      ['started', 'Сотрудник начал работу'],
      ['progress', 'Изменился чек-лист'],
      ['submitted', 'Результат ждёт проверки'],
      ['overdue', 'Задача просрочена'],
      ['critical', 'Критическая просрочка', 'В приложении: в составе просрочек', true],
      ['project', 'Отклонение от плана проекта']
    ]],
    ['Итоги работы', [
      ['daily', 'Итоги дня', '19:00', true],
      ['weekly', 'Итоги недели', 'Пятница, 19:00', true]
    ]]
  ];
  const bell = '<svg class="pi" viewBox="0 0 24 24" aria-hidden="true"><path stroke-width="1.7" d="M5.5 10a6.5 6.5 0 0 1 13 0c0 3 1 4.5 2 6a1 1 0 0 1-.9 1.5H4.4a1 1 0 0 1-.9-1.5c1-1.5 2-3 2-6ZM10 20.5a3 3 0 0 0 4 0M12 2v1.5"/></svg>';
  const maxKeys=groups.flatMap(([,items])=>items.map(([key])=>key));
  const validMax=value=>value&&maxKeys.every(key=>typeof value[key]==='boolean');
  let active = 0, epoch = 0;

  async function limit(operation, ms = 12000) {
    let timer;
    try {
      return await Promise.race([operation, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), ms);
      })]);
    } finally { clearTimeout(timer) }
  }
  async function rpc(request, action, data) {
    const result = await limit(request(action, data));
    if (result?.ok !== true) throw new Error('request');
    return result;
  }
  function publicKey(value) {
    const raw = atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'='));
    if (raw.length !== 65 || raw.charCodeAt(0) !== 4) throw new Error('key');
    return Uint8Array.from(raw, c => c.charCodeAt(0));
  }
  // Revoke on the device even if the server is unreachable. The provider will then
  // reject the retired endpoint on the next attempt. Signing out must always finish.
  async function disconnect(request, sub, ms) {
    if (!sub) return {device:true, server:true};
    const [device, server] = await Promise.allSettled([
      limit(Promise.resolve().then(() => sub.unsubscribe()), ms),
      limit(rpc(request, 'unsubscribe', {endpoint:sub.endpoint}), ms)
    ]);
    return {device:device.status === 'fulfilled' && device.value === true, server:server.status === 'fulfilled'};
  }
  async function disable(request) {
    epoch++;
    if (!navigator.serviceWorker || !window.PushManager) return;
    try {
      const reg = await limit(navigator.serviceWorker.ready, 500);
      const sub = await limit(reg.pushManager.getSubscription(), 500);
      await disconnect(request, sub, 1500);
    } catch { /* Missing worker, unsupported browser or permission already removed. */ }
  }

  function preferences(values, maxValues, on) {
    const toggle=(key,label,channel,checked)=>`<label class="nt-switch"><input type="checkbox" role="switch" ${channel==='MAX'?'data-max-pref':'data-pref'}="${key}" aria-label="${label}: ${channel}" ${checked?'checked':''}></label>`;
    const empty=(hint)=>`<span class="nt-na" title="${hint}" aria-label="${hint}">·</span>`;
    return `<div class="nt-matrix"><div class="nt-columns"><span>Тип уведомления</span><span>Приложение</span><span>MAX</span></div>${groups.map(([title,items]) =>
      `<section class="nt-group"><h2>${title}</h2>${items.map(([key,label,time,maxOnly]) =>
        `<div class="nt-option"><div class="nt-label"><span>${label}</span>${time ? '<small>'+time+'</small>' : ''}</div>
          ${!maxOnly&&on?toggle(key,label,'Приложение',values?.[key]):empty(key==='critical'?'Входит в настройку просрочки':maxOnly?'Только MAX':'Устройство не подключено')}
          ${maxValues?toggle(key,label,'MAX',maxValues[key]):empty('Настройки MAX не загружены')}
        </div>`).join('')}</section>`).join('')}</div>`;
  }

  function render(ctx, request) {
    const host = ctx.el, session = epoch;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = navigator.standalone || window.matchMedia?.('(display-mode: standalone)').matches;
    const alive = () => epoch === session && host.isConnected !== false && ctx.el === host;
    const el = id => host.querySelector('#notify-'+id);
    let registration, subscription, key, prefs, maxPrefs, maxConnected, maxLoading=true, maxError=false, pending = false, deviceMode='loading';
    const options = () => host.querySelectorAll('input[data-pref]');
    function status(text, failed=false) {
      if (!alive()) return;
      el('status').textContent = text;
      el('status').classList.toggle('nt-warning',failed);
    }
    function lock(value) {
      pending = value;
      active += value ? 1 : -1;
      if (alive()) disableControls(value);
    }
    function disableControls(value) {
      host.querySelectorAll('.nt-panel button, input[data-pref], input[data-max-pref]').forEach(item => {item.disabled=value});
      host.querySelector('.nt-panel')?.setAttribute('aria-busy',String(value));
    }
    function paint(title, info, mode) {
      if (!alive()) return;
      deviceMode=mode;
      const on = mode === 'on';
      const canPreview = on || (registration && window.Notification?.permission === 'granted' &&
        (mode === 'retry' || mode === 'off'));
      let buttons = '';
      if (on) {
        buttons = '<button id="notify-test" class="btn">Проверить на этом устройстве</button><button id="notify-disable">Отключить</button>';
      } else if (mode === 'off') {
        buttons = '<button id="notify-enable" class="btn">Включить уведомления</button>';
      } else if (mode === 'install') {
        buttons = '<button class="btn" data-install-app>Установить приложение</button>';
      } else if (mode === 'retry') {
        buttons = '<button id="notify-retry" class="btn">Проверить снова</button>';
      }
      host.innerHTML = `<div class="nt-panel">
        <div class="nt-main">
          <section class="nt-device ${on ? 'nt-on' : ''}">
            <header><span class="nt-symbol">${bell}</span><div><h2>${title}</h2><p>${info}</p></div></header>
            ${buttons ? '<div class="nt-actions">'+buttons+'</div>' : ''}
            <p id="notify-status" role="status" aria-live="polite"></p>
          </section>
          ${canPreview ? `<details id="notify-help"><summary>${on ? 'Уведомление не пришло?' : 'Как выглядит уведомление?'}</summary>
            <p>Проверьте разрешение на уведомления и режим «Не беспокоить». Пример создаётся на устройстве без отправки с сервера.</p>
            <button id="notify-preview" class="btn">Показать пример на телефоне</button>
          </details>` : ''}
        </div>
        <div id="notify-options" class="nt-options"></div>
      </div>`;
      paintOptions();
      if (pending) disableControls(true);
      if (canPreview) el('preview').onclick = () => run(preview);
      if (on) {
        el('test').onclick = () => run(test);
        el('disable').onclick = () => run(turnOff);
      }
      if (mode === 'off') el('enable').onclick = () => run(enable);
      if (mode === 'retry') el('retry').onclick = start;
    }
    function maxStatus(text,failed=false) {
      if (!alive()||!el('max-status')) return;
      el('max-status').textContent=text;
      el('max-status').classList.toggle('nt-error',failed);
    }
    function paintOptions() {
      const box=el('options');
      if(!alive()||!box) return;
      const on=deviceMode==='on';
      box.innerHTML=`<section class="pane nt-settings">
        <header class="nt-settings-head"><h2>Каналы доставки</h2>${maxPrefs?`<span class="nt-connection ${maxConnected?'nt-ready':''}">MAX: ${maxConnected?'подключён':'не подключён'}</span>`:''}</header>
        <p class="nt-guide">Приложение: это устройство. MAX: общие настройки, независимо от подключения устройств. Время МСК.</p>
        ${maxLoading?'<p class="nt-guide" role="status">Загружаем настройки MAX…</p>':maxError?'<div class="nt-max-retry"><span>Настройки MAX недоступны</span><button id="notify-max-retry" class="btn">Повторить</button></div>':''}
        <p id="notify-max-status" class="nt-max-status" role="status" aria-live="polite"></p>
        ${on||maxPrefs?preferences(prefs,maxPrefs,on):''}
      </section>`;
      options().forEach(input=>{input.onchange=()=>run(()=>save(input))});
      box.querySelectorAll('[data-max-pref]').forEach(input=>{input.onchange=()=>run(()=>saveMax(input))});
      if(el('max-retry'))el('max-retry').onclick=loadMax;
      if(pending)disableControls(true);
    }
    async function loadMax() {
      maxLoading=true;maxError=false;
      paintOptions();
      try {
        const state=await rpc(ctx.api,'notifications.max.get',{});
        if(!validMax(state.prefs))throw new Error('max_settings');
        maxPrefs=state.prefs;maxConnected=state.connected===true;
      } catch {
        maxError=true;
        // Never present a guessed preference as a saved server setting.
        maxPrefs=null;
      } finally {maxLoading=false;paintOptions()}
    }
    async function saveMax(input) {
      const topic=input.dataset.maxPref, enabled=input.checked;
      if(!maxPrefs || !maxKeys.includes(topic))return;
      maxStatus('Сохраняем…');
      try {
        const result=await rpc(ctx.api,'notifications.max.save',{topic,enabled});
        if(!validMax(result.prefs))throw new Error('max_settings');
        maxPrefs=result.prefs;maxConnected=result.connected===true;
        maxStatus('Настройки MAX сохранены');
      } catch {
        maxStatus('Сохранение не подтверждено. Повторите после проверки связи.',true);
      } finally {
        if(alive())host.querySelectorAll('[data-max-pref]').forEach(item=>{item.checked=!!maxPrefs[item.dataset.maxPref]});
      }
    }
    function denied() {
      paint('Уведомления заблокированы', ios
        ? 'Разрешите уведомления для плановика в настройках устройства.'
        : 'Разрешите уведомления для плановика в настройках браузера и устройства.', 'retry');
    }
    function showConnected() {
      paint('Уведомления включены', 'Настройки для этого устройства · Время МСК', 'on');
    }
    function showDisconnected() {
      paint('На этом устройстве', 'Разрешите уведомления. Сразу после подключения отправим пример с сервера.', 'off');
    }
    async function startDevice() {
      if (ios && !standalone) {
        return paint('Откройте с главного экрана', 'В Safari добавьте плановик на экран «Домой» и запустите его через иконку.', 'install');
      }
      if (!window.isSecureContext || !window.Notification || !navigator.serviceWorker || !window.PushManager ||
          typeof Notification.requestPermission !== 'function') {
        return paint('Уведомления недоступны', ios
          ? 'Обновите iOS или iPadOS до версии 16.4 или новее и откройте приложение с экрана «Домой».'
          : 'Откройте плановик в обычном окне Chrome или Edge с поддержкой уведомлений.');
      }
      if (Notification.permission === 'denied') return denied();
      paint('На этом устройстве','Проверяем подключение…','loading');
      try {
        registration = await limit(navigator.serviceWorker.ready, 9000);
        subscription = await limit(registration.pushManager.getSubscription(), 4000);
        if (!alive()) return;
        const state = await rpc(request, 'status', {endpoint:subscription?.endpoint || ''});
        key = publicKey(state.publicKey);
        prefs = state.prefs;
        if (state.enabled && subscription && Notification.permission === 'granted') showConnected();
        else showDisconnected();
      } catch {
        paint('Нет связи с уведомлениями','Проверьте интернет и повторите подключение.', 'retry');
      }
    }
    async function run(action) {
      if (pending || !alive()) return;
      lock(true);
      try { await action() }
      catch (err) {
        if (window.Notification?.permission === 'denied' && action===enable) denied();
        else if (action === enable && window.Notification?.permission === 'granted') {
          showDisconnected();
          status('Подключение не подтверждено. Повторите попытку или посмотрите пример на устройстве.',true);
          if (alive() && el('help')) el('help').open = true;
        } else status(err?.name === 'NotAllowedError' ? 'Проверьте разрешение на уведомления в настройках устройства.'
          : 'Не удалось подключиться. Проверьте интернет и повторите попытку.',true);
      } finally { lock(false) }
    }
    async function enable() {
      // Keep the permission prompt in the click handler's activation window.
      const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (!alive()) return;
      if (permission === 'denied') return denied();
      if (permission !== 'granted') return status('Уведомления не включены. Подтвердите разрешение на устройстве.');
      status('Подключаем устройство…');
      const manager = registration.pushManager;
      const priorKey = subscription?.options?.applicationServerKey;
      if (priorKey && (priorKey.byteLength !== key.length || new Uint8Array(priorKey).some((b,i) => key[i] !== b))) {
        await disconnect(request, subscription, 3500);
        subscription = null;
      }
      if (!alive()) return;
      // start() resolved this installation's subscription before the user tapped.
      // Avoid an extra asynchronous round trip before the native subscribe call.
      if (!subscription) {
        subscription = await limit(manager.subscribe({userVisibleOnly:true, applicationServerKey:key}), 16000);
      }
      if (!alive()) return;
      const result = await rpc(request,'subscribe',{subscription:subscription.toJSON()});
      if (!result.enabled) throw new Error('inactive');
      if (!alive()) return;
      prefs = result.prefs;
      showConnected();
      await test();
    }
    async function test() {
      status('Отправляем уведомление с сервера…');
      try {
        const result = await rpc(request,'test',{endpoint:subscription.endpoint});
        if (!result.sent) throw new Error('delivery');
        status('Сервер отправил уведомление. Проверьте его на этом устройстве.');
      } catch {
        status('Сервер не подтвердил отправку. Повторите проверку позже.', true);
        if (alive()) el('help').open = true;
      }
    }
    async function preview() {
      try {
        await limit(registration.showNotification('Через 10 минут встреча', {
          body:'Пример на устройстве · Обсуждение плана продаж',
          icon:'./static/icon-192.png',tag:'coo-local-preview',lang:'ru',data:{route:'#overview'}
        }), 5000);
        status('Пример создан на устройстве без отправки с сервера.');
      } catch {
        status('Устройство не показало пример. Проверьте разрешения на уведомления.',true);
      }
    }
    async function save(input) {
      const next = {...prefs, [input.dataset.pref]:input.checked};
      status('Сохраняем…');
      try {
        const result = await rpc(request,'save',{endpoint:subscription.endpoint,prefs:next});
        if (!result.prefs) throw new Error('settings');
        prefs = result.prefs;
        status('Настройки сохранены');
      } catch {
        status('Сохранение не подтверждено. Обновите страницу для проверки.',true);
      } finally {
        if (alive()) options().forEach(item => {item.checked=!!prefs[item.dataset.pref]});
      }
    }
    async function turnOff() {
      status('Отключаем уведомления…');
      const result = await disconnect(request,subscription,8000);
      if (!result.device && !result.server) return status('Отключение не подтверждено. Повторите попытку.',true);
      subscription = null;
      showDisconnected();
      if (!result.server) status('Устройство отключено. Сервер пока не подтвердил отключение.',true);
      else if (!result.device) status('Сервер отключил отправку на это устройство.');
      else status('Уведомления отключены только на этом устройстве.');
    }
    function start() {
      return Promise.allSettled([startDevice(),loadMax()]);
    }
    return start();
  }
  window.PlannerNotifications = {render,disable,busy:()=>active > 0};
})();
