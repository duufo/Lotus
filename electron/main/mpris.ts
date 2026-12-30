import { app, ipcMain, Notification, type BrowserWindow } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dataDir } from '../services/paths.js';
import { logger } from '../services/logger.js';
import type { MediaState } from '../types.js';

function coverUrl(artwork?: string) {
  if (!artwork) return;
  if (/^https?:\/\//i.test(artwork)) return artwork;
  const file = /^media:\/\/local\/covers\/([0-9a-f]{40}\.(?:jpe?g|png|webp|gif))$/.exec(artwork);
  if (file) return pathToFileURL(join(dataDir(), 'covers', file[1])).href;
}

export function installMpris(window: () => BrowserWindow | null) {
  const raise = () => {
    const win = window();
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  };
  let notified: string | undefined;
  let notice: Notification | undefined;
  let latest: MediaState | undefined;
  let player: import('./mediaPlayer.js').MediaPlayer | undefined;
  ipcMain.on('media:position', (event, seconds: number, seeked: boolean) => {
    if (event.sender === window()?.webContents) player?.position(seconds, seeked);
  });
  ipcMain.on('media:state', (event, state: MediaState) => {
    const win = window();
    if (!win || event.sender !== win.webContents) return;
    latest = state;
    const { track } = state;
    player?.update(state, coverUrl(track?.artwork));
    if (state.playing && track && track.id !== notified) {
      notified = track.id;
      if (!win.isFocused() && Notification.isSupported()) {
        notice?.close();
        notice = new Notification({ title: track.title, body: track.artist, silent: true });
        notice.on('click', raise);
        notice.show();
      }
    }
  });

  // D-Bus may be absent, for example when running via SSH.
  const warn = (error: unknown) => logger.warn('MPRIS', String(error));
  void Promise.all([import('dbus-next'), import('./mediaPlayer.js')]).then(async ([{default: dbus}, media]) => {
    const bus = dbus.sessionBus();
    bus.on('error', warn);
    app.once('will-quit', () => bus.disconnect());
    const objectPath = '/org/mpris/MediaPlayer2';
    const service = new media.MediaPlayer(cmd => window()?.webContents.send('media:command', cmd));
    if (latest) service.update(latest, coverUrl(latest.track?.artwork));
    bus.export(objectPath, new media.MediaRoot(raise, () => app.quit()));
    bus.export(objectPath, service);
    player = service;
    const result = await bus.requestName('org.mpris.MediaPlayer2.lotuscloud', dbus.NameFlag.DO_NOT_QUEUE);
    if (result !== dbus.RequestNameReply.PRIMARY_OWNER) warn('Имя D-Bus уже занято');
  }).catch(warn);
}
