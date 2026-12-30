const { contextBridge, ipcRenderer, webFrame } = require('electron');

ipcRenderer.on('lotus:overlay-close',()=>window.dispatchEvent(new Event('lotus-overlay-close')));
const call = (channel, ...args) => ipcRenderer.invoke(channel, ...args);

if (process.platform === 'linux') {
  contextBridge.exposeInMainWorld('lotusMedia', {
    update: state => ipcRenderer.send('media:state', state),
    position: (seconds, seeked) => ipcRenderer.send('media:position', seconds, seeked),
    subscribe: callback => {
      const listener = (_, command) => callback(command);
      ipcRenderer.on('media:command', listener);
      return () => ipcRenderer.removeListener('media:command', listener);
    },
  });
}

contextBridge.exposeInMainWorld('api', {
  overlayWindow:(...args)=>call('lotus:overlay',...args),
  applyRoute: route=>call('music:route',route),
  ...(process.platform === 'win32' ? { zapret: start=>call('music:zapret',start) } : {}),
  ...(process.platform === 'linux' ? {
    scanLocal: (mode, files) => call('local:scan', mode, files?.map(file=>require('electron').webUtils.getPathForFile(file))),
    showLocal: id=>call('local:show',id),
  } : {}),
  testRoute: route=>call('music:test',route),
  getData: () => call('data:get'),
  saveOnExit: data => ipcRenderer.sendSync('data:exit',data),
  setData: (data) => call('data:set', data),
  search: (query, source) => call('search:query', query, source),
  resolveStream: (track, priority, quality, retry) => call('stream:resolve', track, priority, quality, retry),
  trends:id=>call('discovery:trends',id),bio:name=>call('discovery:bio',name),
  importLink: (url) => call('import:link', url),
  getCacheInfo: () => call('cache:info'),
  cacheTrack: (track) => call('cache:download', track),
  getCachedIds: (ids) => call('cache:cachedIds', ids),
  clearCache: () => { window.dispatchEvent(new Event('lotus-playback-reset')); return call('cache:clear'); },
  openExternal: (url) => call('shell:open', url),
  saveTrack: (track) => call('file:save', track),
  windowControl: (action) => call('window:control', action),
  logAudioError: (payload) => call('log:audioError', payload),
  pickImage: () => call('profile:pickAvatar'),
  pickFont: () => call('profile:pickFont'),
  getLyrics: (track) => call('lyrics:get', track),
  getSimilarArtists: (names) => call('similar:artists', names),
  getFreshReleases: (artists) => call('releases:fresh', artists),
  cacheCover: (payload) => call('cover:cache', payload),
  getArtistPhoto: (name) => call('artist:photo', name),
  getStorageInfo: () => call('storage:info'),
  chooseCacheFolder: () => call('storage:chooseCacheFolder'),
  applySystemSettings: (settings) => call('app:systemSettings', settings),
  setZoom: (factor) => webFrame.setZoomFactor(factor),
  onTrayToggle: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('tray:toggle', listener);
    return () => ipcRenderer.removeListener('tray:toggle', listener);
  },
  openAppFolder: (target) => call('app:openFolder', target),
  onImportProgress: (callback) => {
    const listener = (_, value) => callback(value);
    ipcRenderer.on('import:progress', listener);
    return () => ipcRenderer.removeListener('import:progress', listener);
  },
  onToast: (callback) => {
    const listener = (_event, message) => callback(message);
    ipcRenderer.on('toast', listener);
    return () => ipcRenderer.removeListener('toast', listener);
  },
});

ipcRenderer.on('lotus-menu',(_,detail)=>window.dispatchEvent(new CustomEvent('lotus-menu',{detail})));
