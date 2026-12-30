import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
import {currentStreak,addListening} from '../src/listening.ts';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lotus-migration-'));
const file=path.join(dir,'vibecloud-data.json');
const fake='export default {app:{getVersion:()=>"2.0.0",getPath:()=>'+JSON.stringify(dir)+'},ipcMain:{on(){}}}';
const hook=registerHooks({
 resolve(id,context,next){return id==='electron'?{url:'data:text/javascript,'+encodeURIComponent(fake),shortCircuit:true}:next(id,context)}
});
const original={
 profile:{nickname:'QA',role:'developer',avatar:'test',links:[{label:'QA',url:'https://example.org'}]},
 tracks:[{id:'ya:1',title:'QA',artist:'Artist',source:'yandex'}],
 likedIds:['ya:1'],recentIds:['ya:1'],playlists:[{id:'test',name:'QA',trackIds:['ya:1']}],
 settings:{theme:'light',accentColor:'#334455',customCss:'/* QA */',fontSize:18},
 stats:{minutesListened:91,totalPlays:45,trackPlays:{'ya:1':45}}
};
const input=JSON.stringify({accounts:{user:{},owner:{data:{...original,settings:{...original.settings,surfaceStyle:'liquid',lgBlur:14,lgPerformance:true}}}},activeAccountId:'owner'});
fs.writeFileSync(file,input);
const store=await import('../dist-electron/services/store.js');
hook.deregister();
assert.equal(store.storePath(),file);
const data=store.getData();
assert.ok(!('surfaceStyle' in data.settings));
assert(!('lgBlur' in data.settings || 'lgPerformance' in data.settings));
for(const key of ['tracks','likedIds','recentIds','playlists'])assert.deepEqual(data[key],original[key]);
for(const key of ['profile','settings'])for(const [field,value] of Object.entries(original[key]))assert.deepEqual(data[key][field],value);
assert.deepEqual(data.recentTracks,original.tracks);
assert.equal(data.stats.secondsListened,5460);
assert.deepEqual(store.getData(),data);
store.setData({...data,stats:addListening(data.stats,new Map([['Artist',4.9]]))});
assert.equal(store.getData().stats.secondsListened,5464);
assert.equal(store.getData().profile.role,'developer');
assert.equal(fs.readFileSync(file+'.before-2.0.bak','utf8'),input);
for(const [date,expected] of [['2026-12-30',0],['2026-12-31',3],['2027-01-01',3]]){
 assert.equal(currentStreak({streakDays:3,lastListenDate:date},new Date(2027,0,1)),expected);
}
console.log('Migration, backup, profile, library, settings, elapsed seconds and New Year streak OK');