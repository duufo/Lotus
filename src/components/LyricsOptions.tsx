import {ChevronDown,Clock,ListMusic,Minus,Plus} from './lucide';
import {markKey,type LyricRow} from './SyncedLine';
import {useEffect,useRef,useState} from 'react';
import type {Track} from '../types';
import type {PlayerApi} from '../hooks/usePlayer';
import type {useRecordingLyrics} from '../recordingLyrics';
import {parseLrc} from '../lyricRows';
import {formatTime,SOURCE_META} from '../utils';

type Props={active?:LyricRow;position?:number;delay?:number;library:ReturnType<typeof useRecordingLyrics>;track:Track;player:PlayerApi;level:string;ru:boolean};
export function LyricsOptions({library:l,track,player,level,ru,active,position=0,delay=0}:Props){
  const [open,toggle]=useState(false);
  const [error,setError]=useState('');
  const ref=useRef<HTMLDivElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const t=(a:string,b:string)=>ru?a:b;
  const labels:Record<string,string>=ru?
    {plain:'Текст',estimated:'Примерная синхронизация',line:'По строкам',word:'По словам',syllable:'По слогам'}:
    {plain:'Plain text',estimated:'Estimated timing',line:'Lines',word:'Words',syllable:'Syllables'};
  const versions=[track,...track.versions??[]].filter(v=>/^(yt|sc):/.test(v.id));
  const selected=l.selected;
  useEffect(()=>{
    if(!open)return;
    const close=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))toggle(false)};
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopPropagation();toggle(false)}};
    window.addEventListener('pointerdown',close);
    window.addEventListener('keydown',escape,true);
    return ()=>{window.removeEventListener('pointerdown',close);window.removeEventListener('keydown',escape,true)};
  },[open]);
  async function add(file:File){
    try{
      setError('');
      if(file.size>1024*1024)throw Error(t('Максимальный размер — 1 МБ','Maximum size is 1 MB'));
      const raw=(await file.text()).trim();
      const plain=/\.txt$/i.test(file.name);
      if(!raw||(!plain&&!parseLrc(raw).length))throw Error(t('Проверьте разметку и временные метки','Check the format and timestamps'));
      if(!ref.current)return;
      l.add({source:file.name,id:'file:'+file.name,plain:plain?raw:null,synced:plain?null:raw,score:0});
    }catch(e){setError((e as Error).message)}
  }
  const action='rounded-lg bg-white/[.06] px-3 py-2 hover:bg-white/10 disabled:opacity-40';
  const heading='mb-2 mt-4 text-xs font-semibold text-white/60';
  const lineKey=active&&!active.parts?.length?markKey(active):undefined;
  const marked=lineKey?l.marks?.[lineKey]:undefined;
  function markHere(){
    if(!active||!lineKey)return;
    const time=(player.readPosition?.()??(position+delay))-delay;
    if(time>active.time&&time<(active.end??Infinity))l.markEnd(lineKey,time);
  }
  const timed=selected&&!selected.instrumental&&level!=='plain';
  const label=selected?.source||t('Текст','Lyrics');
  const seconds=(l.offset/1000).toFixed(l.offset%100?2:1);
  return <div ref={ref} data-lyrics-options={open} className="lyrics-dock no-drag" onKeyDown={e=>e.stopPropagation()}>
    <div className="lyrics-strip">
      <button className="lyrics-picker" aria-expanded={open} disabled={player.loading} onClick={()=>toggle(!open)}
        title={label+' · '+labels[level]}>
        <ListMusic size={14}/><span className="truncate">{label}</span><ChevronDown size={11}/>
      </button>
      {timed&&<>
        <i aria-hidden/>
        <button aria-label={t('На 100 мс раньше','100 ms earlier')} disabled={l.offset<=-30000} onClick={()=>l.adjust(l.offset-100)}><Minus size={13}/></button>
        <button className="lyrics-clock" title={t('Сбросить задержку','Reset offset')} onClick={()=>l.adjust(0)}>
          <Clock size={12}/>{l.offset>0?'+':''}{seconds}{ru?' с':'s'}
        </button>
        <button aria-label={t('На 100 мс позже','100 ms later')} disabled={l.offset>=30000} onClick={()=>l.adjust(l.offset+100)}><Plus size={13}/></button>
      </>}
    </div>
    {open&&<div className="lyrics-popup">

      <div className="flex items-center justify-between gap-2">
        <div><b>{t('Источник текста','Lyrics source')}</b>
          {selected&&!selected.instrumental&&<small className="block text-white/70">{labels[level]}</small>}
        </div>
        <button disabled={l.loading} className={action} onClick={l.refresh}>{l.loading?t('Поиск…','Searching…'):t('Обновить','Refresh')}</button>
      </div>
      <div className="mt-2 grid gap-1">
        <button className={action+' text-left'} aria-pressed={!l.prefs.chosen} onClick={()=>l.change({chosen:undefined})}>{!l.prefs.chosen?'✓ ':''}{t('Автовыбор','Automatic')}</button>
        {l.options.map(v=><button key={v.id} aria-pressed={v.id===selected?.id} onClick={()=>l.change({chosen:v.id})}
          className={'flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left hover:bg-white/10 '+(selected?.id===v.id?'bg-white/15':'')}>
          <span className="truncate">{v.id===selected?.id?'✓ ':''}{v.source}</span>
          <small className="shrink-0 text-white/60">{v.instrumental?t('Инструментал','Instrumental'):v.synced?(/<\d+:\d+|^\[\d+,\d+\]\(/m.test(v.synced)?labels.word:t('Метки строк','Line timing')):labels.plain}</small>
        </button>)}
      </div>
      {l.failed&&!l.loading&&<p className="mt-2 text-white/60">{t('Часть источников недоступна','Some sources are unavailable')}</p>}
      {l.temporary&&<p role="status">{t('Не удалось сохранить данные на диске','Could not save to disk')}</p>}
      {selected?.plain&&!selected.synced&&<label className="mt-3 flex gap-2"><input type="checkbox" checked={!!l.prefs.estimate} onChange={e=>l.change({estimate:e.target.checked})}/>{labels.estimated}</label>}
      {selected&&!selected.instrumental&&level!=='plain'&&<>
        {lineKey&&active&&<div className="lyrics-mark">
          <div className="truncate text-xs text-white/75">{active.text}</div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <button className={action} onClick={markHere}>{t('Конец фразы здесь','End phrase here')}</button>
            {marked!=null&&<button className="text-xs" title={t('Сбросить','Reset')} onClick={()=>l.markEnd(lineKey)}>↺ {(marked-active.time).toFixed(2)} {t('с','s')}</button>}
          </div>
        </div>}
        <div className={heading}>{t('Задержка этой версии','Offset for this version')}</div>
        <div className="flex items-center justify-between gap-1 tabular-nums">
          <button className={action} onClick={()=>l.adjust(l.offset-100)}>−100</button>
          <button title={t('Сбросить','Reset')} onClick={()=>l.adjust(0)}>{l.offset>0?'+':''}{l.offset} {t('мс','ms')}</button>
          <button className={action} onClick={()=>l.adjust(l.offset+100)}>+100</button>
        </div>
        <input aria-label={t('Задержка','Offset')} type="range" min={-30000} max={30000} step={50} value={l.offset} onChange={e=>l.adjust(+e.target.value)} className="mt-2 w-full accent-white"/>
      </>}
      <div className="mt-4 flex gap-2">
        <input hidden ref={input} type="file" accept=".ttml,.xml,.lrc,.yrc,.txt" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void add(f)}}/>
        <button className={action} onClick={()=>input.current?.click()}>{t('Импорт','Import')} LRC · YRC · TTML · TXT</button>
        {selected?.id.startsWith('file:')&&<button className={action} onClick={()=>l.remove(selected.id)}>{t('Убрать','Remove')}</button>}
      </div>
      {error&&<p role="alert" className="mt-2 text-rose-200">{error}</p>}
      <div className={heading}>{t('Аудиозапись','Recording')}</div>
      <p className="truncate">{track.artists?.map(a=>a.name).join(', ')||track.artist}</p>
      <p className="truncate text-white/60">{[track.album,track.releaseDate?.slice(0,4)].filter(Boolean).join(' · ')}</p>
      <p className="truncate text-white/60">{player.via} · {player.candidateId||t('Версия неизвестна','Unknown version')}</p>
      {'__TAURI_INTERNALS__' in window&&versions.map(v=><button key={v.id} disabled={v.id===player.candidateId} title={v.id}
        className="mt-1 flex w-full justify-between rounded-xl px-3 py-2 hover:bg-white/10 disabled:opacity-60"
        onClick={()=>{toggle(false);player.selectRecording(v)}}>
        <span>{v.id===player.candidateId?'✓ ':'▷ '}{SOURCE_META[v.source]?.label}</span>
        <span>{formatTime(v.duration)}</span>
      </button>)}
    </div>}
  </div>
}
