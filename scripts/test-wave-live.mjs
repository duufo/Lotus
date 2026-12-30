import {similarForArtists} from '../dist-electron/services/similar.js';
import {searchItunes} from '../dist-electron/services/releases.js';
import {rankWave,defaultWaveTags} from '../src/wave.ts';
const names=process.argv.slice(2);
if(!names.length)names.push('Radiohead','Massive Attack','Nirvana');
const related=await similarForArtists(names);
const likes=[];
for(const artist of names){
  try{
    const track=(await searchItunes(artist)).find(t=>t.artist===artist);
    if(track)likes.push(track);
  }catch(e){console.error(artist,e.cause?.message??e.message)}
}
const data={settings:{tasteBoosts:{}},tracks:likes,likedIds:likes.map(t=>t.id),recentIds:[],stats:{trackPlays:{},totalPlays:0,trackMeta:{}},playlists:[]};
const queue=rankWave(data,defaultWaveTags,[],{},17,[],related.tracks,{},10);
console.table(queue.map(t=>({artist:t.artist,title:t.title})));
if(!related.artists.length||!likes.length||queue.length<10)process.exitCode=1;
