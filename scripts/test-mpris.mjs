import assert from 'node:assert/strict';
import { MediaPlayer, MediaRoot } from '../dist-electron/main/mediaPlayer.js';

const sent = [];
const player = new MediaPlayer(cmd => sent.push(cmd));
const root = new MediaRoot(() => sent.push('raise'), () => sent.push('quit'));
assert.equal(root.Identity, 'Lotus');
assert.equal(player.PlaybackStatus, 'Stopped');
assert.equal(player.CanSeek, false);
const state = {
  track: { id: 'local:/Тест 1.ogg', title: 'Песня', album: 'Альбом', artist: 'Группа' },
  duration: 123.45, playing: true, rate: 1.25, volume: .7, shuffle: false, repeat: 'one', hasQueue: true,
};
player.update(state, 'file:///test.png');
assert.equal(player.PlaybackStatus, 'Playing');
assert.equal(player.LoopStatus, 'Track');
assert.equal(player.Metadata['mpris:length'].value, 123450000n);
assert.deepEqual(player.Metadata['xesam:artist'].value, ['Группа']);
assert.equal(player.Metadata['xesam:album'].value, 'Альбом');
assert.equal(player.Metadata['mpris:artUrl'].value, 'file:///test.png');
player.position(16.125, true);
assert.equal(player.Position, 16125000n);
const track = player.Metadata['mpris:trackid'].value;
player.SetPosition('/stale', 1n);
player.SetPosition(track, -1n);
player.SetPosition(track, 500000000n);
player.SetPosition(track, 2000000n);
player.Seek(-500000n);
player.Volume = 2;
player.Shuffle = true;
player.LoopStatus = 'Playlist';
player.Pause();
player.update({ ...state, playing: false });
assert.equal(player.PlaybackStatus, 'Paused');
player.Stop();
assert.equal(player.PlaybackStatus, 'Stopped');
player.Play();
player.PlayPause();
player.Next();
player.Previous();
root.Raise();
root.Quit();
assert.deepEqual(sent, [
  {action:'position', value:2}, {action:'seek', value:-.5}, {action:'volume', value:1},
  {action:'shuffle', value:true}, {action:'repeat', value:'all'}, {action:'pause'},
  {action:'stop'}, {action:'play'}, {action:'toggle'}, {action:'next'}, {action:'previous'},
  'raise', 'quit',
]);
console.log('MPRIS interface unit tests passed (no live bus).');

// Optional Linux smoke test: dbus-run-session -- node scripts/test-mpris.mjs --playerctl
if (process.argv.includes('--playerctl')) {
  const { default: dbus } = await import('dbus-next');
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const run = promisify(execFile);
  const ctl = async (...args) => (await run('playerctl', ['-p', 'lotuscloud', ...args], { timeout: 5000 })).stdout.trim();
  const bus = dbus.sessionBus();
  try {
    player.update(state);
    bus.export('/org/mpris/MediaPlayer2', root);
    bus.export('/org/mpris/MediaPlayer2', player);
    const reply = await bus.requestName('org.mpris.MediaPlayer2.lotuscloud', dbus.NameFlag.DO_NOT_QUEUE);
    assert.equal(reply, dbus.RequestNameReply.PRIMARY_OWNER);
    assert.equal(await ctl('status'), 'Playing');
    assert.equal(await ctl('metadata', 'xesam:title'), 'Песня');
    assert.equal(Number(await ctl('position')), 16.125);
    sent.length = 0;
    for (const action of ['play-pause', 'next', 'previous', 'pause', 'play']) await ctl(action);
    await ctl('position', '2');
    await ctl('position', '1+');
    await ctl('volume', '0.5');
    await ctl('stop');
    assert.deepEqual(sent, [
      {action:'toggle'}, {action:'next'}, {action:'previous'}, {action:'pause'}, {action:'play'},
      {action:'position', value:2}, {action:'seek', value:1}, {action:'volume', value:.5}, {action:'stop'},
    ]);
    console.log('D-Bus/playerctl smoke test passed.');
  } finally {
    bus.disconnect();
  }
}
