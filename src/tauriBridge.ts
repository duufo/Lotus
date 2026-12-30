import {createCatalogSearch} from './catalogSearch';
import type {AppData, VibeApi} from './types';

type Invoke = <T>(name: string, args?: Record<string, unknown>) => Promise<T>;
type Listen = <T>(name: string, cb: (event: {payload: T}) => void) => Promise<() => void>;
type Host = Window & {
  __TAURI_INTERNALS__?: {invoke: Invoke};
  __TAURI__?: {event: {listen: Listen}};
};

// Tauri injects its v2 JS API into this window. No Tauri package in Android's bundle.
export function installTauriBridge(host: Host = window as Host) {
  if (host.api || host.lotusNative || !host.__TAURI_INTERNALS__) return;
  const invoke: Invoke = (name, args) => host.__TAURI_INTERNALS__!.invoke(name, args);
  if(host.document?.head)void invoke<string>('relay_origin').then(origin=>{
    if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))return;
    const link=host.document.createElement('link');
    link.rel='preconnect';
    link.crossOrigin='anonymous';
    link.href=origin;
    host.document.head.append(link);
  }).catch(()=>{});
  function listen<T>(name: string, callback: (value: T) => void, ready?: () => Promise<void>) {
    let disposed = false;
    const unlisten = host.__TAURI__!.event.listen<T>(name, ({payload}) => {
      if (!disposed) callback(payload);
    });
    void unlisten.then(ready).catch(console.error);
    return () => { disposed = true; void unlisten.then(stop => stop()).catch(console.error); };
  }

  // Serialise IPC writes. A rejected write must not block subsequent attempts.
  let pending = Promise.resolve();
  let finished = false;
  let closing = false;
  let snapshot: (() => AppData | null) | undefined;
  const save = (data: AppData) => {
    const next = pending.catch(()=>{}).then(()=>invoke<void>('set_data',{data}));
    pending = next;
    return next;
  };
  const catalog=createCatalogSearch(invoke);
  let sequence=0;
  const invalidatePlayback=()=>host.dispatchEvent?.(new Event('lotus-playback-reset'));
  const api: VibeApi = {
    ...(typeof navigator!=='undefined'&&navigator.userAgent.includes('Windows')?{discordRpc:(enabled:boolean,activity:unknown)=>invoke<void>('discord_rpc',{enabled,activity})}:{}),
    mainHidden:()=>invoke<boolean>('main_hidden'),
    overlayWindow:(action,w,h,x,y)=>invoke('overlay_window',{action,w,h,x,y}),
    getData: () => invoke('get_data'),
    setData: save,
    onBeforeExit: read => { snapshot = read; return () => { if (snapshot === read) snapshot = undefined; }; },
    // Synchronous beforeunload cannot wait for WebView2 IPC. Normal close goes through
    // lotus:close-requested, which awaits the final write before allowing native exit.
    saveOnExit: data => {
      if (finished) return true;
      void save(data).catch(console.error);
      return false;
    },
    windowControl: action => invoke('window_control',{action}),
    setZoom: factor => { void invoke('set_zoom',{factor}).catch(console.error); },
    applySystemSettings: settings => invoke('apply_system_settings',{settings}),
    onTrayToggle: callback => listen('tray:toggle', callback),
    onImportProgress: callback => listen('import:progress',callback),
    onToast: callback => listen('toast',callback),
    getStorageInfo: () => invoke('storage_info'),
    getCacheInfo: () => invoke('cache_info'),
    getCachedIds: ids => invoke('cached_ids',{ids}),
    applyRoute: async route => {await invoke('apply_route',{route});catalog.clear();invalidatePlayback()},
    testRoute: route => invoke('test_route',{route}),
    zapret: start => invoke('zapret',{start}),
    search: catalog.search,
    resolveStream: async (track,priority,quality,retry,signal) => {
      if(!signal)return invoke<import('./types').StreamResponse>('resolve_stream',{track,priority,quality,retry});
      signal.throwIfAborted();
      const requestId=++sequence;
      const cancel=()=>{void invoke('cancel_resolution',{requestId}).catch(()=>{})};
      signal.addEventListener('abort',cancel,{once:true});
      try{return await invoke<import('./types').StreamResponse>('resolve_stream',{track,priority,quality,retry,requestId})}
      finally{signal.removeEventListener('abort',cancel)}
    },
    prefetchStream: async (track,priority,quality,bufferCached,signal) => {
      const args={track,priority,quality,...(bufferCached?{bufferCached}:{})};
      if(!signal)return invoke<import('./types').StreamResponse|void>('prefetch_stream',args);
      signal.throwIfAborted();
      const requestId=++sequence;
      const cancel=()=>{void invoke('cancel_prefetch',{requestId}).catch(()=>{})};
      signal.addEventListener('abort',cancel,{once:true});
      try{return await invoke<import('./types').StreamResponse|void>('prefetch_stream',{...args,requestId})}
      finally{signal.removeEventListener('abort',cancel)}
    },
    trends: id => invoke('trends',{id}),
    bio: name => invoke('bio',{name}),
    importLink: url => invoke(host.location?.pathname === '/beta' ? 'beta_import' : 'import_link',{url}),
    cacheTrack: track => invoke('cache_track',{track}),
    clearCache: () => {catalog.clear();invalidatePlayback();return invoke('clear_cache')},
    openExternal: url => invoke('open_external',{url}),
    saveTrack: track => invoke('save_track',{track}),
    logAudioError: payload => invoke('log_audio_error',{payload}),
    pickImage: () => invoke('pick_image'),
    pickFont: () => invoke('pick_font'),
    getLyrics: (track,provider) => invoke('get_lyrics',{track,provider}),
    getSimilarArtists: names => invoke('similar_artists',{names}),
    getFreshReleases: names => invoke('fresh_releases',{names}),
    cacheCover: payload => invoke('cache_cover',{payload}),
    getArtistPhoto: name => invoke('artist_photo',{name}),
    chooseCacheFolder: () => invoke('choose_cache_folder'),
    setCacheFolder: folder => invoke('set_cache_folder',{folder}),
    openAppFolder: target => invoke('open_app_folder',{target}),
  };
  host.api = api;
  if(['#overlay','#tray'].includes(host.location?.hash||''))return;
  listen('lotus:visibility',()=>host.dispatchEvent(new Event('lotus-visibility')));
  listen('lotus:overlay-close',()=>host.dispatchEvent(new Event('lotus-overlay-close')));
  listen('lotus:close-requested', async () => {
    if (closing) return;
    closing = true;
    try {
      const current = snapshot?.();
      if (current) await save(current);
      await pending;
      finished = true;
      await invoke('finish_exit');
    } catch (error) {
      finished = false;
      closing = false;
      console.error(error);
      await invoke('exit_failed').catch(console.error);
    }
  }, () => invoke<void>('bridge_ready'));
  host.addEventListener('mousedown', event => {
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    if (event.target.closest('.drag-region') && !event.target.closest('.no-drag,button,input,textarea,a,select')) {
      void invoke('window_control',{action:event.detail===2?'maximize':'drag'}).catch(console.error);
    }
  });
}
