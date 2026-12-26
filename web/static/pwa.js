(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const installed = matchMedia('(display-mode: standalone)');
  const sheet = $('install-sheet'), native = $('install-native'), bar = $('pwa-update');
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(navigator.userAgent);
  let promptEvent = null, isInstalled = installed.matches || !!navigator.standalone;
  let guard = () => true;
  window.PlannerPWA = {guard: check => {guard = check}};
  function describe() {
    document.documentElement.classList.toggle('pwa-installed', isInstalled);
    const steps = $('install-steps');
    native.hidden = !promptEvent || isInstalled;
    $('install-done').hidden = !native.hidden;
    $('install-info').hidden = isInstalled;
    $('install-platform').textContent = isInstalled ? 'Приложение установлено' :
      ios ? 'Установка на iPhone и iPad' : android ? 'Установка на Android' : 'Установка приложения';
    if (isInstalled) {
      steps.textContent = 'Открывайте плановик с помощью значка приложения.';
      return;
    }
    if (promptEvent) {
      steps.textContent = 'Плановик будет открываться в отдельном окне. Подтвердите установку на этом устройстве.';
      return;
    }
    // Static instructions only. Never copy a personal URL into the install flow.
    if (ios) {
      steps.innerHTML = '<ol><li>Откройте эту страницу в Safari.</li><li>Нажмите <b>«Поделиться»</b> и выберите <b>«На экран Домой»</b>.</li><li>Если есть переключатель «Открывать как веб-приложение», включите его. Нажмите <b>«Добавить»</b>.</li></ol>';
    } else if (android) {
      steps.innerHTML = '<ol><li>Откройте страницу в <b>Chrome</b> и нажмите <b>⋮</b> в меню браузера.</li><li>Выберите <b>«Установить приложение»</b>, «Установить и создать ярлык» или «Добавить на главный экран».</li><li>Нажмите <b>«Установить»</b>. На телефоне появится иконка плановика.</li></ol>';
    } else {
      steps.innerHTML = '<ol><li>Откройте плановик в <b>Chrome</b> или <b>Edge</b>.</li><li>Нажмите значок установки в адресной строке или выберите установку приложения в меню браузера.</li><li>Подтвердите установку.</li></ol>';
    }
  }
  function showInstructions() {
    describe();
    if (!sheet.open) sheet.showModal();
  }
  describe();
  document.addEventListener('click', event => {
    if (event.target.closest('button[data-install-app]')) showInstructions();
  });
  $('install-close').onclick = $('install-done').onclick = () => sheet.close();
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    describe();
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    isInstalled = true;
    describe();
  });
  native.onclick = async () => {
    if (!promptEvent || native.disabled) return;
    const event = promptEvent;
    promptEvent = null;
    native.disabled = true;
    try {
      await event.prompt();
      if ((await event.userChoice).outcome === 'accepted') sheet.close();
    } catch { /* The browser may have used its own prompt; show the manual steps. */ }
    finally {native.disabled = false; describe()}
  };
  if (new URLSearchParams(location.search).get('install') === '1') {
    // Defer until the owner link, if any, has been consumed by the planner.
    window.addEventListener('DOMContentLoaded', () => {
      history.replaceState(null, '', location.pathname + location.hash);
      if (!isInstalled && !document.querySelector('dialog[open]')) showInstructions();
    }, {once:true});
  }

  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  const sw = navigator.serviceWorker;
  let registration, waiting = null, applying = false, dismissed = false, changed = false;
  let checkedAt = 0, reset;
  function canReload() {
    return !document.hidden && !document.querySelector('dialog[open]') && guard();
  }
  function offer() {
    if (!registration || dismissed || applying) return;
    waiting = registration.waiting;
    bar.hidden = !(changed || (waiting && sw.controller));
  }
  function observe() {
    const next = registration.installing;
    if (next) next.addEventListener('statechange', offer);
    offer();
  }
  function check(force = false) {
    if (!registration || document.hidden || !navigator.onLine) return;
    offer();
    if (!force && Date.now() - checkedAt < 15 * 60 * 1000) return;
    checkedAt = Date.now();
    registration.update().catch(() => {checkedAt = 0});
  }
  function ready() {
    clearTimeout(reset);
    if (applying && canReload()) {
      location.reload();
      return;
    }
    applying = false;
    changed = true;
    offer();
  }
  let controlled = !!sw.controller;
  sw.addEventListener('controllerchange', () => {
    // First install claims the current page; never reload another tab or an edit.
    if (controlled || applying) ready();
    controlled = true;
  });
  $('pwa-apply').onclick = () => {
    if (applying || !canReload()) {
      bar.querySelector('span').textContent = 'Завершите ввод и повторите';
      return;
    }
    if (changed) return location.reload();
    if (!waiting) return offer();
    applying = true;
    bar.hidden = true;
    reset = setTimeout(() => {applying = false; offer()}, 12000);
    waiting.postMessage({type:'ACTIVATE_UPDATE'});
  };
  $('pwa-later').onclick = () => {dismissed = true; bar.hidden = true};
  async function connect() {
    if (registration) return check(true);
    try {
      registration = await sw.register('./sw.js', {scope:'./', updateViaCache:'none'});
      registration.addEventListener('updatefound', observe);
      observe();
      checkedAt = Date.now();
    } catch { /* The online planner stays usable when installation is disabled. */ }
  }
  window.addEventListener('online', connect);
  document.addEventListener('visibilitychange', () => check());
  window.addEventListener('pageshow', event => {if (event.persisted) check()});
  setInterval(() => check(), 15 * 60 * 1000);
  connect();
})();
