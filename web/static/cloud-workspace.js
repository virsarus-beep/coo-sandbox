(function(root) {
  'use strict';
  const OWNER_STORAGE_KEY = 'daya-coo-owner-link-v1';
  const OWNER_API = 'https://zoctuhhxmobxzzgqgmtn.supabase.co/functions/v1/coo-tasks/owner/workspace';
  const validToken = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
  function createCloudWorkspace() {
    let token = null, started = false, listener = () => {}, context = {}, generation = 0;
    let state = {connected:false,loading:false,error:'',workspace:null,updatedAt:null,storageAvailable:true};
    const snapshot = () => ({...state});
    const notify = () => listener(snapshot());
    function consumeLink() {
      const hash = context.location?.hash || '';
      if (!hash.startsWith('#workspace=')) return false;
      const match = /^#workspace=([a-f0-9]{64})$/.exec(hash);
      context.history?.replaceState(null,'',`${context.location.pathname}${context.location.search || ''}#overview`);
      generation++;
      if (!match) { token=null;state={...state,connected:false,loading:false,error:'Ссылка рабочего пространства неполная. Откройте её целиком.',workspace:null};notify();return true; }
      token=match[1];state={...state,connected:true,error:'',workspace:null};
      try { context.storage?.setItem(OWNER_STORAGE_KEY,token); } catch { state.storageAvailable=false; }
      return true;
    }
    async function refresh() {
      if (!token || state.loading) return;
      const currentToken=token, requestGeneration=generation;
      state={...state,loading:true,error:''};notify();
      const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),20000);
      try {
        const response=await (context.fetcher || root.fetch)(OWNER_API,{method:'GET',headers:{'X-COO-Owner-Token':currentToken},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
        if ([401,403,404,410].includes(response.status)) throw new Error('access');
        const body=await response.json();
        if (!response.ok || body?.ok!==true || !body.workspace || !Array.isArray(body.workspace.assignments) || !Array.isArray(body.workspace.events) || !Array.isArray(body.workspace.followups)) throw new Error('unavailable');
        if (requestGeneration!==generation || currentToken!==token) return;
        state={...state,workspace:body.workspace,updatedAt:new Date().toISOString(),error:''};
      } catch (error) {
        if (requestGeneration!==generation || currentToken!==token) return;
        state={...state,error:error.message==='access'?'Доступ к поручениям и календарю закрыт. Откройте актуальную ссылку рабочего пространства.':'Не удалось обновить поручения и календарь. Проверьте соединение и повторите.',...(error.message==='access'?{workspace:null}:{})};
      } finally {
        clearTimeout(timer);
        if (requestGeneration===generation && currentToken===token) { state={...state,loading:false};notify(); }
      }
    }
    async function initialize(options={}) {
      let storage=context.storage;
      if(Object.hasOwn(options,'storage'))storage=options.storage;
      else if(!storage){try{storage=root.localStorage;}catch{state.storageAvailable=false;}}
      context={location:root.location,history:root.history,...context,...options,storage};
      if (typeof options.onChange==='function')listener=options.onChange;
      const linked=consumeLink();
      if (!started) {
        started=true;
        if (!linked) { try { const saved=context.storage?.getItem(OWNER_STORAGE_KEY);if(validToken(saved))token=saved; } catch { state.storageAvailable=false; } }
        state={...state,connected:!!token};
        await refresh();
      } else if (linked) { state={...state,loading:false};await refresh(); }
      return linked;
    }
    return {snapshot,initialize,refresh};
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={createCloudWorkspace,OWNER_STORAGE_KEY,OWNER_API};
  if(typeof window!=='undefined')window.COO_CLOUD_WORKSPACE=createCloudWorkspace();
})(globalThis);
