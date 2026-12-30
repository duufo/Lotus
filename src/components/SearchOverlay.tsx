import {TrackStatus} from '../components/TrackStatus';
import {ArtistActions,belongsTo} from './ArtistActions';
import type {Settings} from '../types';
import {Terminal} from './lucide';
import {playIntent,signalIntent} from '../hooks/playIntent';
import {libraryMatches,rankCatalog} from '../catalogSearch';
import { ArtistAvatar } from './ArtistAvatar';
import { useMediaMenu } from './MediaMenu';
import {RubberSegment} from './beta-ui/RubberSegment'
import { useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react';
import type { SearchResponse, SourceFilter, Track } from '../types';
import { useT } from '../i18n';
import { cn, SOURCE_META } from '../utils';
import { HeartIcon, CloseIcon, PlusIcon, SearchIcon } from './icons';
import { PlatformIcon } from './PlatformIcon';
import { TrackCover } from './TrackCover';

export const PLATFORMS: Array<{ key: Exclude<SourceFilter, 'all'>; label: string }> = [
  ...(typeof window!=='undefined' && (window.lotusNative || '__TAURI_INTERNALS__' in window) ? [{ key: 'youtube' as const, label: 'YouTube Music' }] : []),
  { key: 'soundcloud', label: 'SoundCloud' },
  { key: 'itunes', label: 'iTunes (Apple Music)' },
  { key: 'spotify', label: 'Spotify' },
  { key: 'yandex', label: 'Яндекс Музыка' },
];


export function SearchOverlay({
  open, hiddenSources, library, settings, change,
  onClose,
  query,
  onQuery,
  source,
  onSource,
  onPlay,
  onAdd,
  onLike,likedIds,
  currentId,
}: {
  open: boolean;
  settings:Settings;
  change:(patch:Partial<Settings>)=>void;
  library?: Track[];
  hiddenSources?: import('../types').Source[];
  onClose: () => void;
  query: string;
  onQuery: (value: string) => void;
  source: SourceFilter;
  onSource: (source: SourceFilter) => void;
  onPlay: (track: Track, list: Track[]) => void;
  onAdd: (track: Track) => void;
  onLike?:(track:Track)=>void;likedIds: string[];
  currentId: string | null;
}) {
  const [term,submit]=useState('');
  const expanded=!!term;
  const [tab,setTab]=useState('all');
  const artistsOnly=tab==='artists';
  useEffect(()=>{if(!open){submit('');setTab('all')}},[open]);
  const openMenu = useMediaMenu();
  const { t,lang } = useT();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const libraryRef=useRef(library);
  libraryRef.current=library;
  const [composing,setComposing]=useState(false);
  useEffect(()=>{
    if(!open||composing||term===query.trim()||query.trim().length<2||/^https?:/.test(query.trim()))return;
    const timer=setTimeout(()=>{submit(query.trim());setTab('all')},source==='spotify'?520:240);
    return ()=>clearTimeout(timer);
  },[query,term,open,composing,source]);
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useLayoutEffect(() => {
    if (!open) return;
    const focus = () => inputRef.current?.focus({preventScroll:true});
    focus();
    const frame = requestAnimationFrame(() => {
      if (!inputRef.current?.closest('.lotus-search')?.contains(document.activeElement)) focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open],.media-menu')) { onClose(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, expanded]);

  
  useEffect(() => {
    if (!open) return;
    setResponse(null);
    setLoading(!!term);
    if(!term)return;
    const controller=new AbortController();
    const {signal}=controller;
    const enabled=PLATFORMS.map(p=>p.key).filter(key=>!hiddenSources?.includes(key));
    const receive=(response:SearchResponse)=>{
      if(!signal.aborted)setResponse(response);
    };
    async function search(){
      if('__TAURI_INTERNALS__' in window){
        const saved=libraryMatches(term,libraryRef.current??[],source,hiddenSources);
        if(saved.length)receive({results:saved,errors:{}});
        return window.api.search(term,source,enabled,signal,receive,saved);
      }
      if(source!=='all'||!hiddenSources?.length)return window.api.search(term,source);
      const lists=await Promise.all(enabled.map(async key=>{
        try{return await window.api.search(term,key)}
        catch(error){return {results:[],errors:{[key]:String(error)}}}
      }));
      const seen=new Set<string>();
      return {results:lists.flatMap(l=>l.results).filter(track=>{
        const name=[track.artist,track.title].join(' / ').toLowerCase();
        if(hiddenSources?.includes(track.source)||seen.has(name))return false;
        seen.add(name);
        return true;
      }),errors:Object.assign({},...lists.map(l=>l.errors))};
    }
    void search().then(receive).catch(error=>receive({results:[],errors:{[source]:String(error)}}))
      .finally(()=>{if(!signal.aborted)setLoading(false)});
    return ()=>controller.abort();
  },[term,source,open,hiddenSources]);

  const results=useMemo(()=>{
    if(!response)return [];
    return '__TAURI_INTERNALS__' in window?response.results:rankCatalog(term,[response.results]);
  },[term,response]);
  const first=results.find(t=>belongsTo(t,term))??results[0];
  useEffect(()=>{
    if(!open||!first||term.length<3||term!==query.trim()||tab!=='all'&&tab!=='tracks')return;
    const clean=(s:string)=>s.toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,'');
    const q=clean(term);
    if(!q)return;
    const exact=[first.title,first.artist+first.title,first.title+first.artist].some(s=>clean(s)===q);
    signalIntent(first,exact?220:480);
    return ()=>signalIntent(first,0,true);
  },[term,first,open,tab,query]);
  const artists = useMemo(() => {
    const found = new Map<string, Track>();
    for (const track of results) {
      const key = track.artist.trim().toLowerCase();
      if (key && !found.has(key)) found.set(key, track);
    }
    const match = term.toLowerCase();
    return [...found.values()].sort((a,b) => Number(b.artist.toLowerCase() === match) - Number(a.artist.toLowerCase() === match));
  }, [results,term]);
  const ordered=useMemo(()=>{
    const name=artists[0]?.artist;
    if(!name||tab!=='all')return results;
    const rank=(t:Track)=>belongsTo(t,name)?0:1;
    return [...results].sort((a,b)=>rank(a)-rank(b));
  },[results,artists,tab]);
  const errors = Object.entries(response?.errors ?? {}) as Array<[SourceFilter, string]>;

  const albums=useMemo(()=>{
    const groups=new Map<string,Track[]>();
    for(const track of results){
      if(!track.album?.trim())continue;
      const key=track.artist+' · '+track.album;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key)!.push(track);
    }
    return [...groups];
  },[results]);

  return (
    <div
      inert={!open} data-results={expanded || undefined}
      className={`lotus-search fixed inset-0 z-[75] ${open ? 'is-open' : ''}`}

    >
      <div className="mx-auto w-full max-w-[690px] px-6">
        <div className="search-drop">
          {/* Капсула поиска */}
          <div className="search-field flex island-bar h-[56px] items-center gap-3  bg-[#060607] px-4 shadow-xl">
            <Terminal className="mono-prompt" size={18}/>
            <button
              onClick={() => onClose()}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-dim transition hover:bg-white/10 hover:text-white"
              aria-label={t('search.close')}
            >
              {query ? <CloseIcon size={16} /> : <SearchIcon size={16} />}
            </button>

            <div className="relative min-w-0 flex-1">
              <input
                ref={inputRef}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing && query.trim()) {
                    event.preventDefault();
                    submit(query.trim());setTab('all');
                  }
                }}
                onCompositionStart={()=>setComposing(true)}
                onCompositionEnd={()=>setComposing(false)}
                value={query}
                onChange={event=>{onQuery(event.target.value);submit('')}}
                placeholder={lang==='en'?'What would you like to hear?':'Что включить?'}
                spellCheck={false}
                className="w-full bg-transparent text-[16px] font-medium text-white caret-white outline-none placeholder:text-dim/70"
                aria-label={t('search.title')}
              />

            </div>

            <RubberSegment className="flex shrink-0 items-center gap-1">
              {PLATFORMS.filter(p=>!hiddenSources?.includes(p.key)).map((platform) => {
                const active = source === platform.key;
                return (
                  <button
                    key={platform.key}
                    onClick={() => onSource(active ? 'all' : platform.key)}
                    aria-label={platform.label}
                    aria-pressed={active}
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-full transition',
                      active ? 'bg-white/[0.12] ring-1 ring-white/25' : source === 'all' ? 'opacity-80 hover:opacity-100' : 'opacity-35 hover:opacity-80',
                    )}
                  >
                    <PlatformIcon source={platform.key} size={20} />
                  </button>
                );
              })}
            </RubberSegment>
          </div>

          {expanded && (
            <div data-exit={false} className="search-panel mt-3 overflow-hidden  border border-white/[0.08] bg-[#0b0b0d]/95 shadow-[0_30px_90px_rgba(0,0,0,0.6)]">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3 text-[10px] font-bold uppercase tracking-[0.18em] text-dim">
                <span>{loading && !results.length ? t('common.loading') : `${t('search.resultsHint').split('—')[0]?.trim() || 'Результаты'} · ${results.length}`}</span>
                <span className="normal-case tracking-normal">{source === 'all' ? t('search.source.all') : SOURCE_META[source as Exclude<SourceFilter, 'all'>].label}</span>
              </div>

              <div className="search-tabs">
                {[['all',lang==='en'?'All':'Все'],['tracks',lang==='en'?'Tracks':'Треки'],['artists',lang==='en'?'Artists':'Артисты'],['albums',lang==='en'?'Albums':'Альбомы']].map(([key,title])=>
                  <button key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}>{title}</button>)}
              </div>
              <div key={term+source+tab} className="search-scroll max-h-[54vh] overflow-y-auto p-2">
                {(artistsOnly||tab==='all')&&(artistsOnly?artists:artists.slice(0,1)).map(track=>
                  <div className="search-performer" key={track.artist}>
                    <button className="artist-profile-link" data-artist={track.artist}>
                      <ArtistAvatar src={track.artistPhoto} name={track.artist} size={68}/>
                      <span><b>{track.artist}</b><small>{lang==='en'?'Artist':'Исполнитель'}</small></span>
                    </button>
                    <ArtistActions compact name={track.artist} settings={settings} change={change}/>
                  </div>)}
                {errors.length>0&&<details className="px-3 py-1 text-[11px] text-dim" open={source!=='all'||(!results.length&&!loading)}>
                  <summary className="cursor-pointer">{lang==='en'?'Unavailable sources':'Недоступные источники'} · {errors.length}</summary>
                  {errors.map(([key, message]) => (
                  <p key={key} className="px-3 py-1.5 text-[11px] text-amber-200/80">
                    <b>{key === 'all' ? t('common.all') : SOURCE_META[key as Exclude<SourceFilter, 'all'>].label}:</b> {message}
                  </p>
                ))}</details>}

                {!loading && (tab==='albums'?!albums.length:artistsOnly?!artists.length:!results.length) && errors.length === 0 && (
                  <p className="px-3 py-6 text-center text-[12px] text-dim">{t('search.nothing')}</p>
                )}

                {(tab==='all'||tab==='tracks') && (tab==='all'&&albums.length?ordered.slice(0,4):ordered).map(track => (
                  <div
                    {...playIntent(track)}
                    key={track.source+'-'+track.id}
                    role="button"
                    tabIndex={0}
                    onContextMenu={event => openMenu?.(event, track)} onClick={() => onPlay(track, ordered)}
                    onKeyDown={(event) => { if (event.target===event.currentTarget && event.key === 'Enter') onPlay(track, ordered); }}
                    className={cn(
                      'group flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 transition hover:bg-white/[0.06]',
                      
                    )}
                  >
                    <TrackCover src={track.artwork} artist={track.artist} title={track.title} className="h-12 w-12 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <p className={cn('truncate text-[13px] font-bold', track.id === currentId ? 'text-accent' : 'text-white')}>{track.title}</p>
                      <p className="mt-0.5 truncate text-[11px] text-dim">{track.artist}</p>
                    </div>
                    <button className="search-heart" aria-pressed={likedIds.includes(track.id)} aria-label={likedIds.includes(track.id)?(lang==='en'?'Unlike':'Убрать из любимых'):(lang==='en'?'Like':'В любимые')} onClick={e=>{e.stopPropagation();onLike?.(track)}}><HeartIcon size={18} filled={likedIds.includes(track.id)}/></button>
                    <TrackStatus track={track}/>
                    <button
                      onClick={(event) => { event.stopPropagation(); onAdd(track); }}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-dim opacity-0 transition hover:bg-lime hover:text-ink group-hover:opacity-100"
                      aria-label={t('player.toLibrary')}
                    >
                      <PlusIcon size={16} />
                    </button>
                  </div>
                ))}
                {(tab==='all'||tab==='albums')&&albums.length>0&&<section className="search-records">
                  <h3>{lang==='en'?'Albums':'Альбомы'}</h3>
                  <div>{albums.map(([key,list])=>
                    <button key={key} {...playIntent(list[0])} onClick={()=>onPlay(list[0],list)}
                      onContextMenu={e=>openMenu?.(e,{kind:'album',title:list[0].album!,artist:list[0].artist,tracks:list,artwork:list[0].artwork})}>
                      <TrackCover tilt="none" src={list[0].artwork} className="aspect-square w-full rounded-xl"/>
                      <b>{list[0].album}</b><small>{list[0].artist}</small>
                    </button>)}</div>
                </section>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
