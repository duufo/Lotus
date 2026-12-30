import {App} from './nativeApi';
import {registerPlugin,type PluginListenerHandle} from './nativeApi';
import {platformBridge,playbackOptions} from './platformBridge';
import type {Track} from '../src/types';

type Cutout=Record<'top'|'bottom'|'left'|'right',number>&{dockBottom?:number};
function applyCutout(insets:Cutout){
 if(insets.dockBottom!=null)document.documentElement.style.setProperty('--dock-inset-bottom',insets.dockBottom+'px');
 for(const side of ['top','bottom','left','right'] as const){
  document.documentElement.style.setProperty('--cutout-'+side,(insets[side]||0)+'px');
 }
}
type State={event:string;position:number;duration:number;id:string;code:number};
const service=registerPlugin<{
 control:(params:Record<string,unknown>)=>Promise<void>;
 watchSpectrum(params:{enabled:boolean}):Promise<void>;
 addListener(name:'spectrum',cb:(s:{values:number[]})=>void):Promise<PluginListenerHandle>;
 getCutout():Promise<Cutout>;
 setBarTheme(params:{light:boolean}):Promise<void>;
 addListener(name:'cutout',cb:(s:Cutout)=>void):Promise<PluginListenerHandle>;
 addListener(name:'state',cb:(s:State)=>void):Promise<PluginListenerHandle>;
}>('LotusAudio');
void service.addListener('cutout',applyCutout);
window.addEventListener('lotus-theme',e=>{
 void service.setBarTheme({light:(e as CustomEvent<boolean>).detail}).catch(()=>{/* Optional on older shells */});
});
void service.getCutout().then(applyCutout).catch(()=>{/* WebView safe-area fallback */});
void service.addListener('spectrum',({values})=>window.dispatchEvent(new CustomEvent('lotus-spectrum',{detail:values})));
let headers:Record<string,string>|undefined;
let metadata:Track|undefined,hls=false,normalize=false;
class NativeAudio extends EventTarget{
 preload='';paused=true;duration=NaN;seeking=false;crossOrigin=null;error:{code:number;message:string}|null=null;
 rate=1;
 bands:number[]=[];
 set equalizer(values:number[]){
  this.bands=values;
  if(!this.fresh)void service.control({command:'eq',bands:values});
 }
 get playbackRate(){return this.rate}
 set playbackRate(v:number){this.rate=v;if(!this.fresh)void service.control({command:'tempo',value:v})}
 epoch=0;position=0;source='';gain=1;fresh=true;
 get src(){return this.source}
 set src(value:string){this.epoch++;this.error=null;this.source=value;this.fresh=true;this.position=0;this.paused=true;this.duration=NaN}
 get volume(){return this.gain}
 set volume(value:number){this.gain=value;if(!this.fresh)void service.control({command:'volume',value})}
 get currentTime(){return this.position}
 set currentTime(value:number){this.position=value;void service.control({command:'seek',value})}
 removeAttribute(name:string){if(name==='src')this.src=''}
 load(){}
 async play(){
  if(!this.source||!metadata)return;
  const epoch=this.epoch;
  const command=this.fresh?'load':'play';
  this.fresh=false;
  await service.control({command,url:this.source,headers,id:metadata.id+'#'+epoch,title:metadata.title,artist:metadata.artist,artwork:command==='load'?metadata.artwork:undefined,keep:playbackOptions.keep,skipSilence:!!playbackOptions.settings.skipSilence,hls,normalize,bands:this.bands,tempo:this.rate,value:this.gain});

 }
 pause(){if(!this.fresh)void service.control({command:'pause'})}
}
let audio:NativeAudio;
// A long recording or a pause can outlive both the signed URL cache and the reserve.
let standby:{track:Track;at:number;refreshing:boolean}|undefined;
window.addEventListener('lotus-cancel-stream',()=>{standby=undefined});
function refreshReserve(){
 const entry=standby,settings=playbackOptions.settings;
 if(!entry||entry.refreshing||settings.quickStart===false||audio.paused||!audio.duration||
    audio.duration-audio.currentTime>18||Date.now()-entry.at<72000)return;
 entry.refreshing=true;
 void platformBridge.resolveStream(entry.track,settings.sourcePriority,settings.audioQuality).then(result=>{
   if(standby===entry)window.lotusNative?.prepare?.(entry.track,result);
 }).catch(()=>{if(standby===entry)standby=undefined});
}
window.api=platformBridge;
window.lotusNative={
 prepare:(track,result)=>{
   standby={track,at:Date.now(),refreshing:false};
   void service.control({command:'prepare',url:result.url,id:track.id,hls:result.hls,headers:result.headers}).catch(()=>{});
 },
 watchSpectrum:enabled=>void service.watchSpectrum({enabled}),
 minimize:()=>void App.minimizeApp(),
 audio:()=>{audio=new NativeAudio();return audio as unknown as HTMLAudioElement},
 configure:(track,stream,level,requestHeaders)=>{headers=requestHeaders;metadata=track;hls=stream;normalize=level}
};
void App.addListener('appStateChange',({isActive})=>{if(isActive&&audio?.src)void service.control({command:'sync'})});
void App.addListener('backButton',()=>window.dispatchEvent(new Event('lotus-back')));
void service.addListener('state',state=>{
 if(!audio||!audio.source||state.id!==metadata?.id+'#'+audio.epoch)return;
 if(state.event==='retry'){audio.dispatchEvent(new Event('retry'));return}
 if(['prev','next'].includes(state.event)){window.dispatchEvent(new Event('lotus-'+state.event));return}
 audio.position=state.position/1000;
 if(state.duration>0&&state.duration/1000!==audio.duration){audio.duration=state.duration/1000;audio.dispatchEvent(new Event('durationchange'))}
 if(state.event==='playing'){audio.paused=false;audio.error=null}
 if(state.event==='error'){
  const code=state.code||2;
  const message=code===401?'Сервис требует авторизации':code===403?'Сервис отклонил ссылку на аудио':
   code===429?'Сервис временно ограничил запросы':code===2001||code===2002?'Нет соединения с аудиосервисом':
   code>=3000&&code<5000?'Не удалось декодировать аудио':'Не удалось загрузить аудиопоток';
  audio.error={code,message};
 }
 if(['pause','ended','error'].includes(state.event))audio.paused=true;
 if(state.event==='timeupdate')refreshReserve();
 audio.dispatchEvent(new Event(state.event));
});
void import('../src/main').catch(window.lotusError);

import './search.css';
import './refine.css';
import './glass.css';
