import dbus from 'dbus-next';
import { createHash } from 'node:crypto';
import type { MediaCommand, MediaState } from '../types.js';

const { Interface } = dbus.interface;
const { Variant } = dbus;
const read = (signature: string) => ({ signature, access: 'read' as const });
const micros = (seconds: number) => BigInt(Math.round(seconds * 1e6));
const loops = { off: 'None', all: 'Playlist', one: 'Track' };

export class MediaRoot extends Interface {
  Identity = 'Lotus';
  DesktopEntry = 'com.lotuscloud.desktop';
  CanQuit = true;
  CanRaise = true;
  HasTrackList = false;
  SupportedUriSchemes: string[] = [];
  SupportedMimeTypes: string[] = [];
  constructor(private raise: () => void, private quit: () => void) {
    super('org.mpris.MediaPlayer2');
  }
  Raise() { this.raise(); }
  Quit() { this.quit(); }
}
MediaRoot.configureMembers({
  properties: {
    Identity: read('s'), DesktopEntry: read('s'), CanQuit: read('b'), CanRaise: read('b'),
    HasTrackList: read('b'), SupportedUriSchemes: read('as'), SupportedMimeTypes: read('as'),
  },
  methods: { Raise: {}, Quit: {} },
});

export class MediaPlayer extends Interface {
  private state: MediaState = {
    track: null, playing: false, duration: 0, rate: 1, volume: .8,
    shuffle: false, repeat: 'off', hasQueue: false,
  };
  private stopped = true;
  private trackPath = '';
  Position = 0n;
  Metadata: Record<string, dbus.Variant> = {};
  CanControl = true;
  constructor(private send: (cmd: MediaCommand) => void) {
    super('org.mpris.MediaPlayer2.Player');
  }
  get PlaybackStatus() { return this.state.playing ? 'Playing' : this.stopped ? 'Stopped' : 'Paused'; }
  get CanPlay() { return this.state.hasQueue; }
  get CanPause() { return !!this.state.track; }
  get CanGoNext() { return this.CanPlay; }
  get CanGoPrevious() { return this.CanPlay; }
  get CanSeek() { return this.CanPause && this.state.duration > 0; }
  get Rate() { return this.state.rate; }
  get MinimumRate() { return this.Rate; }
  get MaximumRate() { return this.Rate; }
  get Volume() { return this.state.volume; }
  set Volume(value: number) {
    if (Number.isFinite(value)) this.send({ action: 'volume', value: Math.max(0, Math.min(1, value)) });
  }
  get Shuffle() { return this.state.shuffle; }
  set Shuffle(value: boolean) { this.send({ action: 'shuffle', value }); }
  get LoopStatus() { return loops[this.state.repeat]; }
  set LoopStatus(status: string) {
    const value = (Object.keys(loops) as MediaState['repeat'][]).find(k => loops[k] === status);
    if (value) this.send({ action: 'repeat', value });
  }
  Play() { this.send({ action: 'play' }); }
  Pause() { this.send({ action: 'pause' }); }
  PlayPause() { this.send({ action: 'toggle' }); }
  Stop() {
    this.stopped = true;
    this.send({ action: 'stop' });
    if (!this.state.playing) Interface.emitPropertiesChanged(this, { PlaybackStatus: this.PlaybackStatus }, []);
  }
  Next() { this.send({ action: 'next' }); }
  Previous() { this.send({ action: 'previous' }); }
  Seek(offset: bigint) {
    if (this.CanSeek) this.send({ action: 'seek', value: Number(offset) / 1e6 });
  }
  SetPosition(path: string, value: bigint) {
    if (this.CanSeek && path === this.trackPath && value >= 0n && value <= micros(this.state.duration))
      this.send({ action: 'position', value: Number(value) / 1e6 });
  }
  Seeked(value: bigint) { return value; }

  position(seconds: number, seeked: boolean) {
    if (!Number.isFinite(seconds) || seconds < 0) return;
    this.Position = micros(seconds);
    if (seeked) this.Seeked(this.Position);
  }
  update(state: MediaState, artUrl?: string) {
    const keys = ['PlaybackStatus','CanPlay','CanPause','CanSeek','CanGoNext','CanGoPrevious',
      'Volume','Shuffle','LoopStatus','Rate','MinimumRate','MaximumRate'] as const;
    const before = keys.map(k => this[k]);
    const old = this.state;
    const { track, duration } = state;
    if (old.track?.id !== track?.id) this.Position = 0n;
    if (!track || state.playing) this.stopped = !track;
    this.state = state;
    const changed: Record<string, unknown> = {};
    keys.forEach((k,i) => { if (before[i] !== this[k]) changed[k] = this[k]; });
    if (duration !== old.duration || JSON.stringify(old.track) !== JSON.stringify(track)) {
      this.Metadata = {};
      if (track) {
        this.trackPath = '/org/mpris/MediaPlayer2/track/t' + createHash('sha256').update(track.id).digest('hex');
        this.Metadata = {
          'mpris:trackid': new Variant('o', this.trackPath),
          'xesam:title': new Variant('s', track.title),
          'xesam:artist': new Variant('as', [track.artist]),
        };
        if (duration > 0) this.Metadata['mpris:length'] = new Variant('x', micros(duration));
        if (track.album) this.Metadata['xesam:album'] = new Variant('s', track.album);
        if (artUrl) this.Metadata['mpris:artUrl'] = new Variant('s', artUrl);
      }
      changed.Metadata = this.Metadata;
    }
    if (Object.keys(changed).length) Interface.emitPropertiesChanged(this, changed, []);
  }
}
MediaPlayer.configureMembers({
  properties: {
    PlaybackStatus: read('s'), Metadata: read('a{sv}'), Position: read('x'),
    Rate: read('d'), MinimumRate: read('d'), MaximumRate: read('d'),
    Volume: { signature: 'd' }, Shuffle: { signature: 'b' }, LoopStatus: { signature: 's' },
    CanGoNext: read('b'), CanGoPrevious: read('b'), CanPlay: read('b'), CanPause: read('b'),
    CanSeek: read('b'), CanControl: read('b'),
  },
  methods: {
    Play: {}, Pause: {}, PlayPause: {}, Stop: {}, Next: {}, Previous: {},
    Seek: { inSignature: 'x' }, SetPosition: { inSignature: 'ox' },
  },
  signals: { Seeked: { signature: 'x' } },
});
