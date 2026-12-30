import {TrackSheet} from './mobile/TrackSheet';
import {Portrait} from './mobile/Portrait';
import {PlayingId} from './components/TrackStatus';
import {clearLyricAnswers} from './recordingLyrics';
import {clearPlaybackCache, playbackUsage} from './hooks/playbackCache';
import {useDesktop} from './desktop/useDesktop'
import { motion } from 'motion/react'
import { Presentation, response } from './components/beta-ui/Presentation'
import { MediaMenu, MenuContext, menuAt, type MenuAction, type MenuState } from './components/MediaMenu';
import { DesktopMotion } from './components/CoverTilt';
import { useReducedMotion } from './components/beta-ui/useReducedMotion'
import {PreviewPlayer} from './components/DeskPreview'
import {currentSettings} from './settingsMigration'
import {usePhoneTheme} from './mobile/PhoneTheme';
import { customFace, selectedFont } from './fonts';
import {Backdrop,Wallpaper,useWallpaper} from './components/Wallpaper';
import {Artists} from './press/Discovery';
import {Design,press,Mark} from './press/Press';
import { flushSync } from 'react-dom';
import {PhoneNav} from './mobile/PhoneNav';
import {PhonePlayer} from './mobile/PhonePlayer';
import {PhoneSearch} from './mobile/PhoneSearch';

import * as PhoneIcons from './components/icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { installShinyText } from './components/DelegatedShinyText';
import type { AppData, CacheInfo, ImportResponse, Playlist, Profile, SearchResponse, Settings, SourceFilter, StorageInfo, ToastMessage, Track, View } from './types';
import { ensureAccentContrast, parseRgbTriplet, uid } from './utils';
import { I18nContext, translate } from './i18n';
import { waveStart, waveOutcome, artistKey, instantWave, songKey, played, type Direction, learn, buildWave, defaultWaveTags, newWaveSeed, type WaveTags } from './wave';
import { usePlayer } from './hooks/usePlayer';
import { StatisticsView, Listening } from './views/StatisticsView';
import { addListening, dayKey } from './listening';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { ClipLibrary } from './components/LocalClip';
import { MiniPlayer } from './components/MiniPlayer';
import { FullPlayer, type PlayerAction } from './components/FullPlayer';
import { ToastStack, type ToastItem } from './components/ToastStack';
import { PlaylistModal } from './components/PlaylistModal';
import { Snowfall } from './components/Snowfall';
import { LyricsModal } from './components/LyricsModal';
import { libraryMatches } from './catalogSearch';
import { PLATFORMS, SearchOverlay } from './components/SearchOverlay';
import { ImportModal } from './components/ImportModal';
import type { RowAction } from './components/TrackRow';
import { LotusIcon } from './components/icons';
import { HomeView } from './views/HomeView';
import { LibraryView } from './views/LibraryView';
import { SearchView } from './views/SearchView';
import { ImportView } from './views/ImportView';
import { ProfileView } from './views/ProfileView';
import { SettingsView } from './views/SettingsView';

function withLibraryTracks(library: Track[], items: Track[]) {
  const existing = new Set(library.map(track => track.id));
  const fresh = items.filter(track => !existing.has(track.id));
  return fresh.length ? [...fresh, ...library] : library;
}

type Modal = { type: 'create'; tracks?: Track[] } | { type: 'add'; track: Track } | null;

const DEFAULT_SETTINGS: Settings = {
  coverStyle: 'square',
  deck: 'normal',
  theme: 'dark',
  language: 'ru',
  sourcePriority: 'soundcloud',
  crossfade: false,
  autoplay: true,
  sidebarCollapsed: false,
  background: 'classic',
  backgroundImage: '',
  backgroundBlur: 12,
  backgroundDim: 45,
  glow: true,
  glowIntensity: 18,
  snow: false,
  animations: 'fade',
  audioDeviceId: '',
  audioQuality: 'high',
  normalizeVolume: false,
  gapless: true,
  accentColor: '#FFFFFF',
  tasteBoosts: {},
  orbStyle: 'metaballs',
  colorPreset: 'neutral',
  fontFamily: 'inter',
  customFont: '',
  fontWeight: 'auto',
  fontSize: 16,
  cornerRadius: 'medium',
  progressStyle: 'wave',
  playlistInsert: 'end',
  autoStart: false,
  minimizeToTray: false,
  resourceSaving: 'off',
  customCover: '',
  customCoverEnabled: false,
  customVisualizer: '',
  customVisualizerEnabled: false,
  customCursor: '',
  customCursorEnabled: false,
  customSliderThumb: '',
  customSliderThumbEnabled: false,
  surfaceBlur: 14,
  cardBorderWidth: 1,
  coverSize: 'standard',
  shelfColumns: 5,
  particleEffect: 'off',
  particleSpeed: 1,
  particleDensity: 40,
  customCss: '',
  eqPreset: 'flat',
  eqBass: 0,
  eqVocal: 0,
  eqTreble: 0,
};

function shuffleTracks(tracks: Track[]): Track[] {
  const copy = [...tracks];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const random = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[random]] = [copy[random]!, copy[index]!];
  }
  return copy;
}

/** Средний цвет обложки для динамического фона. */
function useArtworkColor(artwork: string | undefined, enabled: boolean) {
  const [color, setColor] = useState('');
  useEffect(() => {
    setColor('');
    if (!enabled || !artwork) return;
    let cancelled = false;
    let retried = false;

    const extract = (url: string) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        if (cancelled) return;
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 24;
          canvas.height = 24;
          const context = canvas.getContext('2d');
          if (!context) return;
          context.drawImage(image, 0, 0, 24, 24);
          const { data } = context.getImageData(0, 0, 24, 24);
          let red = 0;
          let green = 0;
          let blue = 0;
          let count = 0;
          for (let index = 0; index < data.length; index += 4) {
            if ((data[index + 3] ?? 0) < 128) continue;
            red += data[index] ?? 0;
            green += data[index + 1] ?? 0;
            blue += data[index + 2] ?? 0;
            count += 1;
          }
          if (count) setColor([red,green,blue].map(v=>Math.round(v/count)).join(', '));
        } catch {
          // canvas «испорчен» кросс-доменной обложкой: кэшируем локально
          // (media:// отдаёт CORS) и пробуем извлечь цвет ещё раз.
          if (retried) return;
          retried = true;
          window.api.cacheCover({ url })
            .then((cached) => { if (!cancelled && cached && cached !== url) extract(cached); })
            .catch(() => { /* остаёмся на текущем цвете */ });
        }
      };
      image.onerror=()=>{
        if(cancelled||retried||!/^https?:/.test(url))return;
        retried=true;
        void window.api.cacheCover({url}).then(local=>{if(local&&!cancelled)extract(local)}).catch(()=>{});
      };
      image.src = url;
    };
    extract(artwork);
    return () => { cancelled = true; };
  }, [artwork, enabled]);
  return color;
}

export default function App() {
  useEffect(()=>{return installShinyText()}, []);
  const [data, setData] = useState<AppData | null>(null);
  const previousView = useRef<View>('home');
  const [phone,setPhone]=useState(()=>!!window.lotusNative || (!window.api?.applyRoute&&window.matchMedia('(max-width:767px)').matches));
  useEffect(()=>{
    const mq=window.matchMedia('(max-width:767px)');
    const resize=()=>setPhone(!!window.lotusNative||(!window.api?.applyRoute&&mq.matches));
    mq.addEventListener('change',resize);
    return ()=>mq.removeEventListener('change',resize);
  },[]);
  const [view, setView] = useState<View>(import.meta.env.DEV && location.search==='?preview=profile' ? 'profile' : 'home');
  const [artist,setArtist]=useState('');
  const closeArtist=useCallback(()=>setArtist(''),[]);
  useEffect(()=>{
    if(!press)return;
    const click=(event:MouseEvent)=>{
      if(phone&&(event.target as Element).closest('.ph-mini'))return;
      if(phone&&!(event.target as Element).closest('.ph-artist,.ph-search button[data-artist],.ls-chip,.saved-artist button[data-artist],.portrait-artists button,.artist-page [data-artist]'))return;
      const name=(event.target as Element).closest<HTMLElement>('[data-artist]')?.dataset.artist;
      if(!name)return;
      event.stopPropagation();event.preventDefault();
      setSearchOpen(false);setLyricsOpen(false);window.dispatchEvent(new Event("lotus-collapse"));
      if(view==='player')setView(previousView.current);
      if(drawer.current?.open)drawer.current.close();
      setArtist(name);
    };
    document.addEventListener('click',click,true);
    return ()=>document.removeEventListener('click',click,true);
  },[view,phone]);
  const drawer = useRef<HTMLDialogElement>(null);
  const miniShell = useRef<HTMLDivElement>(null);
  const [settingsMounted, setSettingsMounted] = useState(false);
  const openSettings = () => {
    if(phone){setArtist('');setView('settings');return}
    setSettingsMounted(true);
    void refreshStorage();
    drawer.current?.showModal();
  };
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchSource, setSearchSource] = useState<SourceFilter>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResponse, setSearchResponse] = useState<SearchResponse | null>(null);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [preview, setPreview] = useState<ImportResponse | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const openMenu = useCallback((...args: Parameters<typeof menuAt>) => setMenu(menuAt(...args)), []);
  const [modal, setModal] = useState<Modal>(null);
  const [cacheInfo, setCacheInfo] = useState<CacheInfo>({ files: 0, bytes: 0 });
  const [storage, setStorage] = useState<StorageInfo>({
    userData: '',
    cacheDir: '',
    cache: { files: 0, bytes: 0 },
    downloads: { files: 0, bytes: 0 },
    artwork: { files: 0, bytes: 0 },
    other: { files: 0, bytes: 0 },
    total: 0,
  });
  const [docVisible, setDocVisible] = useState(true);
  const [windowFocused, setWindowFocused] = useState(true);
  const [waveActive, setWaveActive] = useState(false);
  const [waveTags, setWaveTags] = useState<WaveTags>(defaultWaveTags);
  const [waveStarting, setWaveStarting] = useState(false);
  function changeStage(change:()=>void) {
    if (!document.startViewTransition || window.lotusNative || matchMedia('(prefers-reduced-motion: reduce)').matches || document.querySelector('[data-motion="none"]')) return change();
    document.startViewTransition(()=>flushSync(change));
  }
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const toastId = useRef(0);
  const [loadError,setLoadError]=useState(false);
  const loaded = useRef(false);
  const artistPendingRef = useRef(new Map<string,number>());
  const recordAudio = useCallback((artist:string,seconds:number)=>{
    const tally = artistPendingRef.current;
    tally.set(artist, (tally.get(artist)??0)+seconds);
  },[]);

  const reducedMotion = useReducedMotion();
  const settings = data?.settings ?? DEFAULT_SETTINGS;
  useEffect(()=>{
    if(searchSource!=='all' && settings.hiddenSources?.includes(searchSource)) setSearchSource('all');
  },[searchSource,settings.hiddenSources]);
  const wallImage=useWallpaper(settings);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true);
  const isLight = settings.theme === 'light' || (settings.theme === 'system' && !systemDark);
  usePhoneTheme(settings, true, isLight);
  const lang = settings.language;
  const t = useCallback((key: string, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return;
    const handler = () => setSystemDark(media.matches);
    media.addEventListener?.('change', handler);
    return () => media.removeEventListener?.('change', handler);
  }, []);

  const notify = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = ++toastId.current;
    setToasts((items) => items.some(item=>item.type===type && item.text===text) ? items : [...items.slice(-3), { id, text, type }]);
  }, []);

  const refreshStorage = useCallback(async () => {
    try {
      const info=await window.api.getStorageInfo();
      const auto=await playbackUsage().catch(()=>({bytes:0,files:0}));
      setStorage({...info,total:info.total+auto.bytes,cache:{
        bytes:info.cache.bytes+auto.bytes,files:info.cache.files+auto.files
      }});
      setCacheInfo(await window.api.getCacheInfo());
    } catch { /* хранилище может быть недоступно */ }
  }, []);

  // Экономия ресурсов: отключаем тяжёлые анимации, когда окно свернуто или в фоне.
  useEffect(() => {
    const onVisibility = () => setDocVisible(!document.hidden);
    const onFocus = () => setWindowFocused(true);
    const onBlur = () => setWindowFocused(false);
    onVisibility();
    setWindowFocused(document.hasFocus());
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const saveHistory = useRef(false);
  const pendingReset = useRef(false);
  const handleTrackPlayed = useCallback((track: Track) => {
    const inWave=waveRef.current;
    saveHistory.current = true;
    setData((previous) => {
      if (!previous) return previous;
      const today = dayKey();
      const last = new Date();
      last.setDate(last.getDate()-1);
      const yesterday = dayKey(last);
      const stats = { ...previous.stats };
      if (stats.lastListenDate !== today) {
        stats.streakDays = stats.lastListenDate === yesterday ? stats.streakDays + 1 : 1;
        stats.lastListenDate = today;
      }
      stats.totalPlays += 1;
      const key=today.slice(0,7);
      const month=stats.month?.key===key?stats.month:{key,since:today,seconds:0,plays:{},genres:{}} as NonNullable<typeof stats.month>;
      stats.month={...month,plays:{...month.plays,[track.id]:(month.plays[track.id]??0)+1},
        genres:track.genre?{...month.genres,[track.id]:track.genre}:month.genres};
      stats.dailyPlays = {...stats.dailyPlays,[today]:(stats.dailyPlays?.[today]??0)+1};
      stats.trackPlays = { ...(stats.trackPlays ?? {}), [track.id]: (stats.trackPlays?.[track.id] ?? 0) + 1 };
      stats.trackMeta = { ...(stats.trackMeta ?? {}), [track.id]: { title: track.title, artist: track.artist, artwork: track.artwork } };
      return {
        ...previous,
        stats,
        waveLast: played(previous.waveLast,track),
        waveEvents: inWave?waveStart(previous,track):previous.waveEvents,
        recentIds: [track.id, ...previous.recentIds.filter((id) => id !== track.id)].slice(0, 30),
        recentTracks: [track,...(previous.recentTracks ?? []).filter(t=>t.id!==track.id)].slice(0,30),
      };
    });
  }, []);

  const [revision,rebuild]=useState(0);
  const steering=useRef<Direction>({});
  const skippedAt=useRef(-1);
  const playerOptions = useMemo(
    () => ({
      autoplay: settings.autoplay,
      crossfade: settings.crossfade,
      priority: settings.sourcePriority,
      quality: settings.audioQuality,
      normalizeVolume: settings.normalizeVolume,
      gapless: settings.gapless,
      quickStart: settings.quickStart!==false && (phone||'__TAURI_INTERNALS__' in window),
      audioDeviceId: settings.audioDeviceId,
      eqBands:settings.eqBands,eqEnabled:settings.eqEnabled,tempo:settings.tempo,
      eqBass: settings.eqBass,
      eqVocal: settings.eqVocal,
      eqTreble: settings.eqTreble,
      onListen: recordAudio,
      analyse: view==='home' || view==='player' || lyricsOpen || settings.miniLayout === 'studio',
      wave: waveActive,
      continueRadio: (track:Track)=>{if(phone&&dataRef.current?.settings.phoneRadio)void startWave(waveTagsRef.current,track)},
      signal: (track:Track,value:2|4|-3,history?:Track[])=>{
        const current=dataRef.current;
        if(!current||current.settings.hiddenWave?.[songKey(track)])return;
        const inWave=waveRef.current;
        setData(prev=>{
          if(!prev)return prev;
          const trained=learn(prev,track,value);
          return inWave?waveOutcome(trained,track,value===4?{repeat:true}:{outcome:value===2?'completed':'skipped'}):trained;
        });
        if(value!==-3||!history){skippedAt.current=-1;return}
        if(skippedAt.current===history.length-1){
          skippedAt.current=-1;
          steering.current={avoid:track};
          return instantWave(learn(current,track,value),waveTagsRef.current,history,steering.current,waveSeeds.current);
        }
        skippedAt.current=history.length;
      },
    }),
    [settings.eqEnabled,settings.eqBands,settings.tempo,view, settings.miniLayout, waveActive, lyricsOpen, settings.autoplay, settings.crossfade, settings.sourcePriority, settings.audioQuality, settings.normalizeVolume, settings.gapless, settings.quickStart, settings.audioDeviceId, settings.eqBass, settings.eqVocal, settings.eqTreble],
  );
  const player = usePlayer(handleTrackPlayed, notify, playerOptions);
  const playerRef = useRef(player);
  playerRef.current = player;
  useEffect(() => {
    const show = () => {
      if (!playerRef.current.current) return;
      if (view !== 'player') previousView.current = view;
      setLyricsOpen(false);
      setView('player');
    };
    window.addEventListener('lotus-show-track', show);
    return () => window.removeEventListener('lotus-show-track', show);
  }, [view]);
  useEffect(()=>{
    const next=()=>void playerRef.current.next(),prev=()=>void playerRef.current.previous();
    window.addEventListener('lotus-next',next);
    window.addEventListener('lotus-prev',prev);
    return ()=>{window.removeEventListener('lotus-next',next);window.removeEventListener('lotus-prev',prev)};
  },[]);
  useEffect(()=>{
    if(!phone)return;
    const back=()=>{
      if(drawer.current?.open){const button=drawer.current.querySelector<HTMLElement>("[data-studio-back]");if(button)button.click();else drawer.current.close();return}
      if(modal)return setModal(null);
      if(importOpen)return setImportOpen(false);
      const close=document.querySelector<HTMLElement>('.ph-shade')??document.querySelector<HTMLElement>('.ph-full header button')??document.querySelector<HTMLElement>('.ph-detail header button,[data-phone-detail],[data-studio-back],.library-screen>button:first-child');
      if(close)return close.click();
      if(artist)return setArtist('');
      if(view==='home')window.lotusNative?.minimize();
      else setView(view==='stats'?'profile':view==='profile'?'settings':'home');
    };
    window.addEventListener('lotus-back',back);
    return ()=>window.removeEventListener('lotus-back',back);
  },[phone,modal,importOpen,view,artist]);

  const artworkColor = useArtworkColor(
    (settings.customCoverEnabled&&settings.customCover)||player.current?.artwork,
    (!phone) || settings.phoneBackground==='color'||settings.phoneEffect==='spot'||settings.phoneStyle==='material' || settings.miniFill==='color' || (settings.glow&&settings.glowSource==='artwork') || settings.colorPreset === 'track' || settings.background === 'dynamic',
  );

  const dataRef = useRef<AppData | null>(data);
  dataRef.current = data;
  const waveRef = useRef(false);
  waveRef.current = waveActive;
  const waveTagsRef = useRef<WaveTags>(waveTags);
  waveTagsRef.current = waveTags;
  const waveRequest = useRef(0);
  const waveSeeds=useRef<Track[]>([]);
  const previewWave=useRef<{data:AppData;tags:WaveTags;tracks:Track[];until:number}|undefined>(undefined);
  const prepareWave=useCallback((tags:WaveTags)=>{
    const data=dataRef.current;
    if(!data||waveRef.current)return;
    const prior=previewWave.current;
    if(prior?.data===data&&prior.tags===tags&&prior.until>Date.now())return prior.tracks[0];
    const tracks=instantWave(data,tags,[],{});
    if(tracks.length)previewWave.current={data,tags,tracks,until:Date.now()+30000};
    return tracks[0];
  },[]);
  const lastWaveSettings=useRef('');
  const [chartRevision,refreshChart]=useState(0);
  const pendingCharts=useRef(false);
  useEffect(()=>{
    const ready=()=>{
      if(!waveRef.current)return;
      pendingCharts.current=true;
      refreshChart(n=>n+1);
    };
    window.addEventListener('lotus-charts-ready',ready);
    return ()=>window.removeEventListener('lotus-charts-ready',ready);
  },[]);
  const startWave = useCallback(async (tags: WaveTags, seed?: Track | Track[]) => {
    const seeds = Array.isArray(seed) ? seed : seed ? [seed] : [];
    const seedTrack = seeds[0];
    const current = dataRef.current;
    if (!current) return;
    const request = ++waveRequest.current;
    skippedAt.current=-1;
    waveSeeds.current=seeds;
    pendingCharts.current=false;
    steering.current=seedTrack?{focus:seedTrack}:{};
    lastWaveSettings.current='';
    setWaveTags(tags);
    setData(prev=>prev?{...prev,wavePrefs:tags}:prev);
    waveTagsRef.current = tags;
    setWaveActive(true);
    waveRef.current = true;
    setWaveStarting(true);
    try {
      // «Волна по треку»: артист выбранного трека резко поднимается в весах,
      // поэтому подборка строится вокруг его звучания, а сам трек исключается.
      const boosts = { ...current.settings.tasteBoosts };
      for (const name of new Set(seeds.map(track => track.artist))) {
        if((boosts[name]??0)>-8)boosts[name] = (boosts[name] ?? 0) + 12;
      }
      // Start from the warm pool or the library. Don't wait for artist lookups on Play.
      const preview=previewWave.current;
      previewWave.current=undefined;
      const local=!seeds.length&&preview?.data===current&&preview.tags===tags&&preview.until>Date.now()
        ?preview.tracks:instantWave(current,tags,[],steering.current,seeds);
      const ready=seedTrack?local.filter(t=>artistKey(t.artist)===artistKey(seedTrack.artist)||
        (seedTrack.genre&&t.genre===seedTrack.genre)||t.relatedTo===seedTrack.artist):local;
      const fresh=ready.filter(t=>!current.waveLast?.[songKey(t)]);
      const list=fresh.length?fresh:await buildWave(current,tags,seeds.map(t=>t.id),boosts,
        newWaveSeed(),[],steering.current,20,seeds);
      if (!waveRef.current || request!==waveRequest.current) return;
      if (!list.length) {
        notify(t('home.wave.empty'), 'info');
        setWaveActive(false);
        waveRef.current = false;
        return;
      }
      await player.playTrack(list[0]!, list);
    } catch (error) {
      if(request!==waveRequest.current)return;
      setWaveActive(false);
      waveRef.current=false;
      notify(error instanceof Error ? error.message : String(error), 'error');
    } finally {
      if (request===waveRequest.current) setWaveStarting(false);
    }
  }, [player, notify, t]);

  const stopWave = useCallback(() => {
    waveRequest.current++;
    setWaveStarting(false);
    setWaveActive(false);
    waveRef.current = false;
  }, []);

  // Replace only unplayed rows. A stale network response must not overwrite a newer choice.
  useEffect(()=>{
    const current=dataRef.current;
    const at=player.index;
    const track=player.queue[at];
    if(!waveActive||waveStarting||!current||!track)return;
    const direction=steering.current;
    const signature=JSON.stringify([revision,settings.likedArtists,settings.shadeLevels,settings.hiddenWave,settings.tasteBoosts,settings.hiddenSources]);
    const first=!lastWaveSettings.current;
    const reset=!first&&(lastWaveSettings.current!==signature||!!direction.focus||!!direction.avoid);
    lastWaveSettings.current=signature;
    const queued=player.queue.slice(at+1);
    // Keep the prepared next item stable while topping up, unless taste settings changed.
    const includeHits=pendingCharts.current;
    pendingCharts.current=false;
    const buffer=queued.length;
    // Keep extra headroom for slow catalogs and rapid skips, including local startup.
    const threshold=first?3:skippedAt.current>=0?6:2;
    if(!reset&&!includeHits&&buffer>threshold){
      if(first)steering.current={};
      return;
    }
    const kept=reset?[]:includeHits?queued.slice(0,1):queued;
    const history=player.queue.slice(0,at+1);
    const plan={...direction,reserved:kept};
    const request=++waveRequest.current;
    let cancelled=false;
    const update=(tail:Track[])=>{
      if(!cancelled&&waveRef.current&&request===waveRequest.current){
        playerRef.current.replaceTail(at,track.id,[...kept,...tail]);
      }
    };
    const seeds=waveSeeds.current;
    if(reset||!kept.length)update(instantWave(current,waveTagsRef.current,history,plan,seeds));
    const boosts={...current.settings.tasteBoosts};
    for(const name of new Set(seeds.map(t=>t.artist))){
      if((boosts[name]??0)>-8)boosts[name]=(boosts[name]??0)+12;
    }
    void buildWave(current,waveTagsRef.current,history.slice(-300).map(t=>t.id),boosts,
      newWaveSeed(),history,plan,20-kept.length,seeds)
      .then(tail=>{
        if(tail.length&&(!includeHits||reset||tail.length+kept.length>=queued.length))update(tail);
        if(!cancelled&&direction===steering.current)steering.current={};
      }).catch(()=>{ /* Continue with local candidates. */ });
    return ()=>{cancelled=true};
  },[waveActive,waveStarting,player.index,revision,chartRevision,settings.likedArtists,settings.shadeLevels,settings.hiddenWave,settings.tasteBoosts,settings.hiddenSources]);



  useEffect(() => {
    const flush = () => {
      const elapsed = new Map<string,number>();
      for (const [artist,time] of artistPendingRef.current) {
        if (time<1) continue;
        elapsed.set(artist, Math.floor(time));
        artistPendingRef.current.set(artist, time-Math.floor(time));
      }
      if (!elapsed.size) return;
      setData(previous=>{
        if (!previous) return previous;
        return {...previous,stats:addListening(previous.stats,elapsed)};
      });
    };
    if (!player.isPlaying) { flush(); return; }
    // The local store serializes the whole library, so batch background listening updates.
    const timer=window.setInterval(flush,docVisible&&windowFocused?5000:30000);
    document.addEventListener('visibilitychange',flush);
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',flush)};
  },[player.isPlaying,docVisible,windowFocused]);

  // Акцентный цвет: перекрашивает лаймовые элементы и текстовые акценты через CSS-переменные.
  useEffect(() => {
    const hex = /^#[0-9a-fA-F]{6}$/.test(settings.accentColor) ? settings.accentColor : '#FFFFFF';
    const red = parseInt(hex.slice(1, 3), 16);
    const green = parseInt(hex.slice(3, 5), 16);
    const blue = parseInt(hex.slice(5, 7), 16);
    const root = document.documentElement;
    root.style.setProperty('--lime', hex);
    root.style.setProperty('--c-lime', `${red} ${green} ${blue}`);
    const factor = isLight ? 0.62 : 1;
    root.style.setProperty('--c-accent', `${Math.round(red * factor)} ${Math.round(green * factor)} ${Math.round(blue * factor)}`);
  }, [settings.accentColor, isLight,settings.colorPreset,artworkColor]);

  // Палитра «Под трек» красит акцент в доминирующий цвет обложки.
  // --c-lime обязан быть в формате "r g b" (без запятых), иначе rgb(... / alpha) невалиден
  // и кнопки становились прозрачными. Темный цвет автоматически осветляется.
  useEffect(() => {
    if (settings.colorPreset !== 'track'||!artworkColor) return;
    const [red, green, blue] = ensureAccentContrast(...parseRgbTriplet(artworkColor));
    const root = document.documentElement;
    root.style.setProperty('--lime', `rgb(${red} ${green} ${blue})`);
    root.style.setProperty('--c-lime', `${red} ${green} ${blue}`);
    const factor = isLight ? 0.62 : 1;
    root.style.setProperty('--c-accent', `${Math.round(red * factor)} ${Math.round(green * factor)} ${Math.round(blue * factor)}`);
  }, [settings.colorPreset, artworkColor, isLight,settings.accentColor]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('light', isLight);
    root.classList.toggle('system', settings.theme === 'system');
    root.classList.toggle('oled', settings.background === 'oled' && !isLight);
  }, [isLight, settings.theme, settings.background]);

  useEffect(() => {
    const root = document.documentElement;
    const font = selectedFont(settings.fontFamily, settings.customFont);
    root.style.setProperty('--app-font', font.key === 'custom' ? "'Inter'" : font.family);
    if (font.key !== 'custom') return;

    let face: FontFace;
    try {
      face = customFace(settings.customFont);
    } catch {
      return;
    }
    let cancelled = false;
    face.load().then(() => {
      if (cancelled) return;
      document.fonts.add(face);
      root.style.setProperty('--app-font', font.family);
    }).catch(() => { /* Keep Inter for unreadable fonts in saved profiles. */ });
    return () => {
      cancelled = true;
      document.fonts.delete(face);
    };
  }, [settings.fontFamily, settings.customFont]);

  // Типографика и скругление углов.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--app-font-weight', settings.fontWeight === 'auto' ? 'normal' : settings.fontWeight);
    const factors: Record<string, string> = { none: '0', small: '0.5', medium: '1', large: '1.5' };
    root.style.setProperty('--radius-factor', factors[settings.cornerRadius] ?? '1');
  }, [settings.fontWeight, settings.cornerRadius]);

  // Размер шрифта: масштабирует всё приложение через zoom рендерера.
  useEffect(() => {
    try { window.api.setZoom(settings.fontSize / 16); } catch { /* старый preload без setZoom */ }
  }, [settings.fontSize]);

  // Глубокая кастомизация поверхностей, плотности и витрин.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--card-border-width', `${settings.cardBorderWidth}px`);
    const covers: Record<string, string> = { compact: '44px', standard: '52px', large: '64px' };
    root.style.setProperty('--row-cover', covers[settings.coverSize] ?? '48px');
    const widths: Record<number, string> = { 3: '280px', 4: '252px', 5: '224px', 6: '198px' };
    root.style.setProperty('--shelf-card-width', widths[settings.shelfColumns] ?? '224px');
  }, [phone,settings.cardBorderWidth, settings.coverSize, settings.shelfColumns]);

  // Кастомные ассеты: визуализатор, курсор и ползунок.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--custom-visualizer', settings.customVisualizerEnabled && settings.customVisualizer ? `url("${settings.customVisualizer}")` : 'none');
    root.style.setProperty('--custom-thumb', settings.customSliderThumbEnabled && settings.customSliderThumb ? `url("${settings.customSliderThumb}")` : 'none');
    document.body.classList.toggle('custom-cursor', settings.customCursorEnabled && Boolean(settings.customCursor));
    if (settings.customCursorEnabled && settings.customCursor) document.body.style.setProperty('--custom-cursor', `url("${settings.customCursor}")`);
  }, [settings.customVisualizerEnabled, settings.customVisualizer, settings.customSliderThumbEnabled, settings.customSliderThumb, settings.customCursorEnabled, settings.customCursor]);

  // Автозапуск и трей применяются в main-процессе только после загрузки данных.
  useEffect(() => {
    if (!loaded.current || !data) return;
    void window.api.applySystemSettings({ autoStart: settings.autoStart, minimizeToTray: settings.minimizeToTray||!!settings.floating?.enabled }).catch(() => {});
  }, [settings.autoStart, settings.minimizeToTray,settings.floating?.enabled, Boolean(data)]);

  useEffect(() => {
    void window.api.getData()
      .then((value) => {
        setData({ ...value, settings: currentSettings(value.settings) });
        if(value.wavePrefs)setWaveTags(value.wavePrefs);
        if(phone&&!loaded.current){
          if(value.settings.phoneStart==='library')setView('library')
          if(value.settings.phoneStart==='track'&&value.recentTracks?.[0])playerRef.current.restoreTrack(value.recentTracks[0])
        }
        loaded.current = true;
      })
      .catch(error => {setLoadError(true); window.lotusError?.(error)});
    void window.api.getCacheInfo().then(setCacheInfo).catch(() => {});
    void refreshStorage();
    const unsubscribeToast = window.api.onToast((message) => notify(message.text, message.type));
    const unsubscribeTray = window.api.onTrayToggle(() => void playerRef.current.toggle());
    return () => { unsubscribeToast(); unsubscribeTray(); };
  }, [notify, refreshStorage]);

  useEffect(() => {
    if (!data || !loaded.current) return;
    const persist = async () => {
      const reset = pendingReset.current;
      pendingReset.current = false;
      try {
        await window.api.setData(data);
        if (reset) notify(translate(data.settings.language, 'settings.saved'), 'success');
      } catch (error) {
        const detail = String(error);
        const conflict = detail.startsWith('Профиль изменён') || detail.startsWith('Файл профиля изменился');
        notify(conflict ? detail : translate(data.settings.language, 'toast.dataSave'), 'error');
      }
    };
    if (saveHistory.current || window.lotusNative || pendingReset.current) {
      saveHistory.current = false;
      void persist();
      return;
    }
    const timer = setTimeout(persist, 250);
    return () => clearTimeout(timer);
  }, [data, notify]);



  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setData((previous) => previous ? { ...previous, settings: { ...previous.settings, ...patch } } : previous);
  }, []);

  useEffect(() => {
    // The debounce and the audio timer may both still be pending at shutdown.
    if (window.api.onBeforeExit) {
      return window.api.onBeforeExit(() => {
        const current = dataRef.current;
        if (!loaded.current || !current) return null;
        return {...current, stats:addListening(current.stats,artistPendingRef.current)};
      });
    }
    const save = (event: BeforeUnloadEvent) => {
      const current=dataRef.current;
      if (!current || !loaded.current) return;
      if (!window.api.saveOnExit({...current,stats:addListening(current.stats,artistPendingRef.current)})) {
        event.preventDefault();
        event.returnValue=true;
        notify(translate(current.settings.language,'toast.dataSave'),'error');
      }
    };
    window.addEventListener('beforeunload',save);
    return ()=>window.removeEventListener('beforeunload',save);
  },[notify]);

  const resetSettings = useCallback(() => {
    void window.api.applyRoute?.({mode:'system',host:'',port:8080});
    pendingReset.current = true;
    setData((previous) => previous ? { ...previous, settings: { ...DEFAULT_SETTINGS } } : previous);
  }, []);

  const updateProfile = useCallback((patch: Partial<Profile>) => {
    setData((previous) => previous ? { ...previous, profile: { ...previous.profile, ...patch } } : previous);
  }, []);

  const searchRequest=useRef<AbortController|null>(null);
  useEffect(()=>()=>searchRequest.current?.abort(),[searchQuery,searchSource,settings.hiddenSources]);
  const doSearch = useCallback(async () => {
    const query = searchQuery.trim();
    if (!query) return;
    searchRequest.current?.abort();
    const request=searchRequest.current=new AbortController();
    const {signal}=request;
    const enabled=PLATFORMS.map(p=>p.key).filter(key=>!settings.hiddenSources?.includes(key));
    const saved=libraryMatches(query,dataRef.current?.tracks??[],searchSource,settings.hiddenSources);
    const receive=(response:SearchResponse)=>{
      if(signal.aborted)return;
      setSearchResponse(response);
      if(response.results.length)setSearching(false);
    };
    setSearching(!saved.length);
    setSearchResponse({results:saved,errors:{}});
    setSearched(true);
    try {
      receive(await window.api.search(query,searchSource,enabled,signal,receive,saved));
    } catch (error) {
      if(signal.aborted)return;
      const message = error instanceof Error ? error.message : t('toast.searchError');
      setSearchResponse({ results: [], errors: { [searchSource]: message } });
      notify(message, 'error');
    } finally {
      if(request===searchRequest.current)setSearching(false);
    }
  }, [searchQuery, searchSource, settings.hiddenSources, notify, t]);

  const [importProgress,setImportProgress] = useState<{done:number;total:number}>();
  useEffect(() => window.api.onImportProgress(setImportProgress), []);
  const importLocal = useCallback(async (mode:'files'|'folder'|'drop',files?:File[])=>{
    if (!window.api.scanLocal || importing) return;
    setImporting(true);
    try {
      const tracks = await window.api.scanLocal(mode,files);
      if (!tracks.length) return;
      setImportUrl('');
      setPreview({name:'Локальная музыка',source:'local',tracks});
      setImportOpen(true);
    } catch (error) { notify(String(error),'error'); }
    finally { setImporting(false); }
  },[importing,notify]);
  useEffect(()=>{
    if (!window.api.scanLocal) return;
    const over=(e:DragEvent)=>{ if(e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    const drop=(e:DragEvent)=>{
      if(!e.dataTransfer?.files.length) return;
      e.preventDefault();
      void importLocal('drop',Array.from(e.dataTransfer.files));
    };
    window.addEventListener('dragover',over);
    window.addEventListener('drop',drop);
    return ()=>{window.removeEventListener('dragover',over);window.removeEventListener('drop',drop);};
  },[importLocal]);
  const doImport = useCallback(async (url: string) => {
    if (importing) return;
    setImportProgress(undefined);
    setImportUrl(url);
    setImportOpen(true);
    setImporting(true);
    setPreview(null);
    try {
      const result = await window.api.importLink(url);
      setPreview(result);
      if (result.warning) notify(result.warning, 'info');
      else notify(t('import.found', { count: result.tracks.length }), 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : typeof error==='string' ? error : t('toast.importError');
      notify(message, 'error');
    } finally {
      setImporting(false);
    }
  }, [importing, notify, t]);

  const saveImport = useCallback(() => {
    if (!preview) return;
    const result = preview;
    const cover = result.cover || result.tracks[result.tracks.length - 1]?.artwork || '';
    setData((previous) => {
      if (!previous) return previous;
      const byId = new Map(previous.tracks.map((track) => [track.id, track]));
      let added = 0;
      for (const track of result.tracks) {
        if (track.source==='local' || !byId.has(track.id)) {
          byId.set(track.id, track);
          added += 1;
        }
      }
      const playlist: Playlist = {
        id: uid('pl'),
        name: result.name,
        artwork: cover,
        trackIds: result.tracks.map((track) => track.id),
        createdAt: Date.now(),
        source: result.source === 'itunes' || result.source === 'local' ? undefined : result.source,
      };
      return {
        ...previous,
        tracks: [...byId.values()],
        playlists: [...previous.playlists, playlist],
        stats: { ...previous.stats, tracksTransferred: previous.stats.tracksTransferred + added },
      };
    });
    notify(t('toast.playlistSaved', { name: result.name }), 'success');
    setPreview(null);
    setImportOpen(false);
    setView('library');
  }, [preview, notify, t]);

  /**
   * Единый надежный стор лайков: при лайке полный объект трека попадает в
   * data.tracks, поэтому карточка сразу появляется в «Медиатека → Любимые».
   * Счетчик и список всегда берутся из одного массива likedIds.
   */
  const toggleLike = useCallback((item: Track | Track[]) => {
    const tracks = Array.isArray(item) ? item : [item];
    const ids = new Set(tracks.map(track => track.id));
    const current = playerRef.current.current;
    const liked = new Set(dataRef.current?.likedIds);
    const remove = tracks.every(track => liked.has(track.id));
    const waveTrack=waveRef.current&&current&&ids.has(current.id)?current:undefined;
    if (waveTrack) {
      steering.current = remove ? {} : { focus: waveTrack };
      skippedAt.current = -1;
      rebuild(n => n + 1);
    }
    setData(previous => {
      if (!previous) return previous;
      if(waveTrack)previous=waveOutcome(previous,waveTrack,{liked:!remove});
      if (remove) return { ...previous, likedIds: previous.likedIds.filter(id => !ids.has(id)) };
      const trackMeta = { ...previous.stats.trackMeta };
      for (const { id, title, artist, artwork } of tracks) trackMeta[id] = { title, artist, artwork };
      return {
        ...previous,
        tracks: withLibraryTracks(previous.tracks, tracks),
        likedIds: [...new Set([...previous.likedIds, ...ids])],
        stats: { ...previous.stats, trackMeta },
      };
    });
  }, []);

  const removeTrack = useCallback((track: Track) => {
    setData((previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        tracks: previous.tracks.filter((item) => item.id !== track.id),
        likedIds: previous.likedIds.filter((id) => id !== track.id),
        recentIds: previous.recentIds.filter((id) => id !== track.id),
        recentTracks: previous.recentTracks?.filter(item=>item.id!==track.id),
        playlists: previous.playlists.map((playlist) => ({
          ...playlist,
          trackIds: playlist.trackIds.filter((id) => id !== track.id),
        })),
      };
    });
    notify(t('toast.trackRemoved'), 'info');
  }, [notify, t]);

  const downloadTrack = useCallback(async (track: Track) => {
    try {
      const result = await window.api.saveTrack(track);
      if (result.saved) setData(d=>d ? {...d, downloadedIds:[...new Set([...(d.downloadedIds ?? []),track.id])],tracks:d.tracks.some(t=>t.id===track.id)?d.tracks:[track,...d.tracks]}:d);
      notify(result.saved ? t('toast.saved') : t('toast.saveCanceled'), result.saved ? 'success' : 'info');
    } catch (error) {
      notify(error instanceof Error ? error.message : t('toast.saveCanceled'), 'error');
    }
  }, [notify, t]);

  const hideTrack = useCallback((item: Track | Track[]) => {
    const tracks = Array.isArray(item) ? item : [item];
    const hidden = Object.fromEntries(tracks.map(track => [songKey(track), { artist: track.artist, title: track.title }]));
    setData(d => d ? { ...d, settings: { ...d.settings, hiddenWave: { ...d.settings.hiddenWave, ...hidden } } } : d);
    const api = playerRef.current;
    if (api.current && hidden[songKey(api.current)]) {
      if (tracks.length === 1 && api.queue.length > 1) void api.next();
      else {
        const next = api.queue.findIndex((t, i) => i > api.index && !hidden[songKey(t)]);
        if (next >= 0) void api.playAt(next);
        else if (api.isPlaying) void api.toggle();
      }
    }
    notify(tracks.length === 1 ? 'Трек скрыт из рекомендаций' : 'Треки скрыты из рекомендаций', 'info');
  }, [notify]);

  const share = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify(t('toast.linkCopied'), 'success');
    } catch { notify(t('toast.linkCopyError'), 'error'); }
  }, [notify, t]);

  const handleRowAction = useCallback((action: RowAction, track: Track) => {
    switch (action) {
      case 'hide': hideTrack(track); break;
      case 'wave': void startWave(waveTagsRef.current, track); break;
      case 'like': toggleLike(track); break;
      case 'playlist': setModal({ type: 'add', track }); break;
      case 'remove': removeTrack(track); break;
      case 'download': void downloadTrack(track); break;
      case 'open':
        if (track.source==='local' && window.api.showLocal) void window.api.showLocal(track.id).then(ok=>{if(!ok) notify('Файл недоступен','info');});
        else if (track.sourceUrl) void window.api.openExternal(track.sourceUrl);
        else notify(t('toast.noSourceLink'), 'info');
        break;
    }
  }, [hideTrack, toggleLike, removeTrack, downloadTrack, notify, t, startWave]);

  const handlePlayerAction = useCallback((action: PlayerAction, track: Track) => {
    switch (action) {
      case 'hide': hideTrack(track); break;
      case 'wave': void startWave(waveTags, track); break;
      case 'like': toggleLike(track); break;
      case 'download': void downloadTrack(track); break;
      case 'lyrics': changeStage(()=>setLyricsOpen(true)); break;
      case 'source':
        if (track.source==='local' && window.api.showLocal) void window.api.showLocal(track.id).then(ok=>{if(!ok) notify('Файл недоступен','info');});
        else if (track.sourceUrl) void window.api.openExternal(track.sourceUrl);
        else notify(`Источник: ${player.via || 'гибридный поиск'}`, 'info');
        break;
      case 'playlist': setModal({ type: 'add', track }); break;
      case 'share':
        void share(track.sourceUrl || track.artist + ' — ' + track.title);
        break;
    }
  }, [hideTrack, toggleLike, downloadTrack, player.via, notify, share, startWave, waveTags]);

  const createPlaylist = useCallback((name: string, cover: string) => {
    const items = modal?.type === 'create' ? modal.tracks ?? [] : [];
    setData(previous => previous ? {
      ...previous,
      tracks: withLibraryTracks(previous.tracks, items),
      playlists: [...previous.playlists, {
        id: uid('pl'), name, artwork: cover, trackIds: items.map(track => track.id), createdAt: Date.now()
      }],
    } : previous);
    setModal(null);
    if (!items.length) setView('library');
    notify(t('toast.playlistCreated', { name }), 'success');
  }, [modal, notify, t]);

  const addToPlaylist = useCallback((playlistId: string, items: Track[]) => {
    setData(previous => {
      if (!previous) return previous;
      return {
        ...previous,
        tracks: withLibraryTracks(previous.tracks, items),
        playlists: previous.playlists.map(playlist => {
          if (playlist.id !== playlistId) return playlist;
          const existing = new Set(playlist.trackIds);
          const fresh = items.map(track => track.id).filter(id => !existing.has(id));
          const trackIds = previous.settings.playlistInsert === 'start'
            ? [...fresh, ...playlist.trackIds] : [...playlist.trackIds, ...fresh];
          return { ...playlist, trackIds, artwork: playlist.artwork || items[0]?.artwork };
        }),
      };
    });
    setModal(null);
    notify(t('toast.trackInPlaylist'), 'success');
  }, [notify, t]);

  const cacheTracks = async (items: Track[]) => {
    const cached: Track[] = [];
    for (const track of items) {
      try {
        if (track.source === 'local' || await window.api.cacheTrack(track)) cached.push(track);
      } catch { /* Continue with the remaining tracks and report the total. */ }
    }
    if (cached.length) {
      setData(d => d && ({ ...d, tracks: withLibraryTracks(d.tracks, cached) }));
      window.dispatchEvent(new Event('lotus-cache-updated'));
    }
    notify((lang === 'ru' ? 'В кэше ' : 'Cached ') + cached.length + ' / ' + items.length,
      cached.length === items.length ? 'success' : 'error');
  };

  const handleMenuAction = (action: MenuAction, playlistId?: string) => {
    if (!menu) return;
    if (action === 'create' || action === 'artist' || action === 'lyrics') drawer.current?.close();
    const target = menu.target;
    const collection = 'tracks' in target;
    const tracks = collection ? [...new Map(target.tracks.map(item => [item.id, item])).values()] : [target];
    const track = tracks[0];
    closeMenu();
    if (collection && action === 'share') {
      void share([target.title, ...tracks.map(item => item.sourceUrl || item.artist + ' — ' + item.title)].join('\n'));
      return;
    }
    if (!track) return;
    switch (action) {
      case 'create':
        setSearchOpen(false);
        setModal({ type: 'create', tracks });
        break;
      case 'playlist': if (playlistId) addToPlaylist(playlistId, tracks); break;
      case 'queue':
        player.append(tracks);
        notify(lang === 'ru' ? 'Очередь обновлена' : 'Queue updated', 'success');
        break;
      case 'artist':
        setImportOpen(false);
        setSearchOpen(false);
        setLyricsOpen(false);
        if (view === 'player') setView(previousView.current);
        setArtist(target.artist || track.artist);
        break;
      case 'cache': void cacheTracks(tracks); break;
      case 'share': handlePlayerAction(action, track); break;
      case 'lyrics':
        setSearchOpen(false);
        handlePlayerAction(action, track);
        break;
      case 'like': collection ? toggleLike(tracks) : handleRowAction(action, track); break;
      case 'hide': collection ? hideTrack(tracks) : handleRowAction(action, track); break;
      case 'wave': collection ? void startWave(waveTagsRef.current, tracks) : handleRowAction(action, track); break;
      case 'open':
        if (player.current?.id === track.id) handlePlayerAction('source', track);
        else handleRowAction('open', track);
        break;
      default: handleRowAction(action, track);
    }
  };

  const playFromSearch = useCallback((track: Track) => {
    const list = searchResponse?.results ?? [];
    stopWave();
    void player.playTrack(track, list);
  }, [searchResponse, player]);

  const [origin,setOrigin]=useState('Очередь');
  const playList = useCallback((tracks: Track[], index: number, context?:string) => {
    if(phone&&tracks[index])setOrigin(context||artist||(view==='search'?'Поиск':view==='library'?'Медиатека':view==='stats'?'Статистика':'Главная'));
    const track = tracks[index];
    if (track) { stopWave(); const single=phone&&dataRef.current?.settings.phoneList===false; void playerRef.current.playTrack(track, single?[track]:tracks, single?0:index); }
  }, [stopWave,phone,artist,view]);

  const shuffleAndPlay = useCallback((tracks: Track[]) => {
    if (!tracks.length) return;
    stopWave();
    if(phone)setOrigin("Медиатека");
    const shuffled = shuffleTracks(tracks);
    void player.playTrack(shuffled[0]!, shuffled);
  }, [player]);

  const addSearchResult = useCallback((track: Track) => {
    setData((previous) => previous && !previous.tracks.some((item) => item.id === track.id)
      ? { ...previous, tracks: [track, ...previous.tracks] }
      : previous);
    notify(t('toast.trackAdded'), 'success');
  }, [notify, t]);

  const clearCache = useCallback(async () => {
    try {
      const [info]=await Promise.all([window.api.clearCache(),clearPlaybackCache(),clearLyricAnswers()]);
      setCacheInfo(info);
      window.dispatchEvent(new Event('lotus-cache-updated'));
      notify(t('toast.cacheCleared'), 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : t('toast.cacheError'), 'error');
      throw error;
    } finally { await refreshStorage(); }
  }, [notify, t, refreshStorage]);

  const chooseCacheFolder = useCallback(async () => {
    try {
      const folder = await window.api.chooseCacheFolder();
      if (folder) {
        notify(t('toast.cacheFolderChanged'), 'success');
        void refreshStorage();
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), 'error');
    }
  }, [notify, t, refreshStorage]);

  const [phoneExpanded,setPhoneExpanded]=useState(false);
  const uiMotion = !reducedMotion && !phoneExpanded && !lyricsOpen && docVisible && (settings.resourceSaving === 'off'
    || (settings.resourceSaving === 'minimized' && docVisible)
    || (settings.resourceSaving === 'background' && docVisible && windowFocused));
  const animationsEnabled = uiMotion && !settingsMounted;
  const backdrop=useMemo(()=>({image:wallImage,color:artworkColor||''}),[wallImage,artworkColor]);
  const customCover = settings.customCoverEnabled ? settings.customCover : '';

  const locale=useMemo(()=>({lang,t}),[lang,t]);
  const settingsPanel=useMemo(()=>data&&(phone?view==='settings'&&!artist:settingsMounted) && (
          <SettingsView showProfile={()=>{if(!phone)drawer.current?.close();setView('profile')}} currentTrack={player.current??undefined} onClose={() => phone?setView("home"):drawer.current?.close()}
            data={data}
            settings={data.settings}
            storageInfo={storage}
            onChange={updateSettings}
            onClearCache={phone ? () => { void clearCache().catch(()=>{}); } : clearCache}
            onPlayList={playList}
            onChooseCacheFolder={() => void chooseCacheFolder()}
            onRefreshStorage={() => void refreshStorage()}
            onReset={resetSettings}
            onUpdateProfile={(patch) => {
              updateProfile(patch);
              if(!phone)notify(t('profile.saved'), 'success');
            }}
          />
          ),[data,phone,view,artist,player.current,settingsMounted,storage,t]);
  useDesktop(!!data&&!phone,settings,player,!!player.current&&!!data?.likedIds.includes(player.current.id),isLight,updateSettings,a=>{
    if(a==='like'&&player.current)toggleLike(player.current)
    if(a==='lyrics'&&player.current)changeStage(()=>setLyricsOpen(v=>!v))
    if(a==='search')setSearchOpen(v=>!v)
    if(a==='settings')openSettings()
    if(a==='player'&&player.current){if(view!=='player')previousView.current=view;setView(view==='player'?previousView.current:'player')}
    if(a==='library'||a==='home'||a==='profile'){setSearchOpen(false);setLyricsOpen(false);setArtist('');setView(a)}
  })
  const page = view==='player' ? previousView.current : view;
  const content = useMemo(() => {
    if(!data||artist)return null;
    switch (page) {
      case 'home':
        return (
          <HomeView magnetic={!phone} showArtwork={docVisible && !lyricsOpen && view!=='player'} getAnalyser={player.getAnalyser}
            onStatistics={()=>setView('stats')}
            data={data}
            onImport={(url) => void doImport(url)}
            onPlayList={playList}
            waveActive={waveActive}
            waveTags={waveTags}
            waveStarting={waveStarting}
            isPlaying={player.isPlaying}
            currentWaveTrack={player.current}
            prepareWave={prepareWave}
            onStartWave={(tags) => void startWave(tags)}
            onStopWave={() => void player.toggle()}
            animationsEnabled={animationsEnabled && view!=='player' && settings.animations!=='none'}
          />
        );
      case 'library':
        return (
          <LibraryView phone={phone}
            onLocal={window.api.importAudio?track=>setData(d=>d?{...d,tracks:[track,...d.tracks],downloadedIds:[track.id,...(d.downloadedIds??[])]}:d):undefined}
            data={data}
            onImport={() => { setImportUrl(''); setPreview(null); setImportOpen(true); }}
            onPlayList={playList}
            onShufflePlay={shuffleAndPlay}
            onQueue={tracks => {
              if (!player.current && tracks[0]) void player.playTrack(tracks[0],tracks);
              else player.append(tracks);
              notify('Очередь обновлена','success');
            }}
            onRename={(id,name)=>setData(d=>d?{...d,playlists:d.playlists.map(p=>p.id===id?{...p,name}:p)}:d)}
            onRowAction={handleRowAction}
            onCreatePlaylist={() => setModal({ type: 'create' })}
            onDeletePlaylist={(id) => setData((previous) => previous ? { ...previous, playlists: previous.playlists.filter((playlist) => playlist.id !== id) } : previous)}
            currentId={player.current?.id ?? null}
            isPlaying={player.isPlaying}
          />
        );
      case 'search':
        if(phone)return <PhoneSearch recent={data.recentTracks} settings={settings} change={updateSettings} hiddenSources={settings.hiddenSources} changeServices={hiddenSources=>updateSettings({hiddenSources})} showPlatforms={settings.showPlatforms!==false} like={toggleLike} liked={data.likedIds} play={playList} add={addSearchResult} query={searchQuery} setQuery={setSearchQuery} source={searchSource} setSource={setSearchSource} importUrl={url=>void doImport(url)}/>;
        return (
          <SearchView
            query={searchQuery}
            source={searchSource}
            onQuery={setSearchQuery}
            onSource={setSearchSource}
            onSubmit={() => void doSearch()}
            response={searchResponse}
            loading={searching}
            searched={searched}
            onPlay={playFromSearch}
            onAdd={addSearchResult}
            onRowAction={handleRowAction}
            onImport={(url) => void doImport(url)}
            likedIds={data.likedIds}
            currentId={player.current?.id ?? null}
            isPlaying={player.isPlaying}
          />
        );
      case 'import':
        return (
          <ImportView
            url={importUrl}
            onUrl={setImportUrl}
            onParse={() => void doImport(importUrl)}
            onSave={saveImport}
            onCancel={() => setPreview(null)}
            onOpenLibrary={() => setView('library')}
            loading={importing}
            preview={preview}
          />
        );
      case 'stats':
        return <StatisticsView data={data} onPlayList={playList}/>;
      case 'settings': return settingsPanel;
      case 'profile':
        if(phone)return <Portrait data={data} back={()=>setView('settings')} stats={()=>setView('stats')} save={updateProfile}/>;
        return (
          <ProfileView
            data={data}
            onUpdateProfile={(patch) => {
              updateProfile(patch);
              notify(t('profile.saved'), 'success');
            }}
            onOpenSettings={openSettings}
          />
        );


    }
  },[settingsPanel,page,view,artist,data,phone,docVisible,lyricsOpen,player.current,player.isPlaying,player.queue,waveActive,waveTags,waveStarting,animationsEnabled,storage,searchSource,page==='search'?searchQuery:'',searchResponse,searching,searched,importUrl,importing,preview]);
  if (!data && loadError) return <div className="flex h-screen flex-col bg-page">
    <TopBar title="Lotus"/>
    <section className="m-auto text-center"><h1 className="text-xl font-bold">{t('toast.dataLoad')}</h1>
      <button className="mt-4 rounded-full bg-lime px-5 py-3 text-ink" onClick={()=>location.reload()}>Повторить</button>
    </section>
  </div>;
  if (!data) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-5 bg-page text-white">
        <span className="flex h-20 w-20 animate-pulse items-center justify-center rounded-3xl bg-transparent"><LotusIcon size={80} /></span>
        <span className="text-lg font-extrabold tracking-tight">Lotus</span>
        <span className="font-pixel text-[10px] text-dim">LOADING…</span>
      </div>
    );
  }

  const animationClass = settings.animations === 'slide' ? 'anim-slide' : settings.animations === 'none' ? 'anim-none' : 'anim-fade';
  const glowColor=settings.glowSource==='artwork'&&artworkColor
    ? 'rgb('+ensureAccentContrast(...parseRgbTriplet(artworkColor)).join(' ')+')'
    : settings.glowSource==='custom'&&settings.glowColor?settings.glowColor:'var(--lime)';
  const bits = !phone;
  const tactile = bits && settings.animations !== 'none' && !reducedMotion;
  const rootStyle = {
    '--c-page': settings.backgroundColor?.match(/^#[a-f0-9]{6}$/i) ? settings.backgroundColor.slice(1).match(/../g)?.map(x=>parseInt(x,16)).join(' ') : undefined,
    '--mobile-height':Math.max(58,Math.min(64,settings.miniCoverSize??52)+12,Math.min(82,settings.miniHeight??68))+'px',
    '--find-radius':(settings.searchRadius??17)+'px','--list-radius':(settings.resultRadius??17)+'px','--find-width':(settings.searchWidth??580)+'px','--find-height':(settings.searchHeight??(settings.searchSkin==='compact'?39:46))+'px','--find-alpha':(settings.searchOpacity??88)/100,'--glow-color':glowColor,
    '--art-rgb':artworkColor||'50,50,54',
    '--dock-height': (player.current && view!=='player' ? settings.miniHeight??96 : 0)+'px',
    '--border-tint': settings.borderTint || 'rgb(var(--c-white) / .075)',
    '--row-gap': settings.density === 'compact'?'3px':settings.density === 'airy'?'14px':'8px', '--glow': settings.glow ? settings.glowIntensity : 0 } as React.CSSProperties;

  return (
    <ClipLibrary loading={player.loading} track={phone?null:player.current} settings={settings}><MenuContext.Provider value={phone ? null : openMenu}><DesktopMotion.Provider value={phone ? null : animationsEnabled && settings.animations !== 'none'}><Presentation.Provider value={tactile ? isLight ? 'light' : 'dark' : 'off'}><Backdrop.Provider value={backdrop}><Design.Provider value={settings}><I18nContext.Provider value={locale}><Listening.Provider value={{player,pin:pins=>updateProfile({pins}),play:playList}}><PlayingId.Provider value={player.isPlaying?player.current?.id:undefined}>
      <div data-effects={uiMotion && settings.animations!=='none'||undefined} data-palette={(!phone&&(isLight||!!settings.phonePalette))||undefined} data-studio={bits||undefined} data-expanded={phoneExpanded||undefined} data-idle={!docVisible||(!windowFocused&&!window.lotusNative)||undefined} data-press={press||undefined} data-skin={phone?undefined:settings.searchSkin||'smoke'} data-find={phone?undefined:'top'} data-spectrum={settings.spectrum} data-rail={settings.rail} data-playing-track={phone&&!!player.current} data-phone={phone?"true":undefined} data-tabs={settings.phoneTabs} data-platforms={settings.showPlatforms!==false?"yes":"no"} className="lotus-window relative h-screen w-screen overflow-hidden bg-page text-white" style={rootStyle} data-motion={settings.animations}>
        <dialog ref={drawer} aria-label={t('settings.title')} className="settings-drawer bg-page text-white"
          onClose={event=>{ if(event.target===event.currentTarget) setSettingsMounted(false); }} onTransitionEnd={event => {
            if (event.target === event.currentTarget && !event.currentTarget.open) setSettingsMounted(false);
          }}
          onClick={event => { if (event.target === event.currentTarget && (bits||press||event.clientX >= event.currentTarget.getBoundingClientRect().right)) drawer.current?.close(); }}>
          {!phone&&<PreviewPlayer.Provider value={player}><DesktopMotion.Provider value={uiMotion && tactile}>{settingsPanel}</DesktopMotion.Provider></PreviewPlayer.Provider>}
        </dialog>
        <div className="lotus-stage relative flex h-full w-full overflow-hidden bg-page">
        {settings.customCss ? <style>{settings.customCss}</style> : null}
        {settings.background!=='classic'&&<Wallpaper s={settings}/>}
        {!phone && <Sidebar light={isLight} motion={uiMotion && settings.animations!=='none'}
          view={settingsMounted?'settings':searchOpen?'search':view}
          onView={next=>{
            setSearchOpen(false);
            if (next==='settings') return openSettings();
            setArtist('');
            if (next==='player' && view!=='player') previousView.current=view;
            setView(next);
          }}
          profile={data.profile}
          miniLayout={view !== 'player' && player.current ? settings.miniLayout ?? 'classic' : undefined}
          onSearch={() => setSearchOpen(v=>!v)}
        />}
        <main className="relative z-10 flex min-w-0 flex-1 flex-col">
          {!phone&&<TopBar title=""/>}
          {phone&&view==='stats'&&<button className="ph-item" onClick={()=>setView('profile')}><PhoneIcons.ChevronLeftIcon/>Профиль</button>}
          <motion.div key={page} data-phone-page={phone?page:undefined} hidden={view==='player'}
            initial={tactile && animationsEnabled ? {opacity:0.62, y:settings.animations==='slide'?12:0} : false}
            animate={{opacity:1,y:0}} transition={tactile ? response : {duration:0}}
            className={`relative min-h-0 flex-1 ${bits||reducedMotion?'':animationClass}`}>{artist?<Artists key={artist} name={artist} back={closeArtist} data={data} change={updateSettings} play={playList} like={toggleLike}/>:content}</motion.div>
          {view==='player' && !lyricsOpen && <div className={`relative min-h-0 flex-1 ${bits?"":animationClass}`}><FullPlayer studio={bits?{color:artworkColor?"rgb("+artworkColor+")":settings.accentColor,active:animationsEnabled && settings.animations!=="none",light:isLight,change:updateSettings}:undefined} settings={settings} player={player} liked={player.current ? data.likedIds.includes(player.current.id) : false} customCover={customCover} likedIds={data.likedIds} onCollapse={() => setView(player.current ? previousView.current : "library")} onAction={handlePlayerAction} /></div>}
        </main>

        <Snowfall
          effect={animationsEnabled ? settings.particleEffect : 'off'}
          speed={settings.particleSpeed}
          density={settings.particleDensity}
        />

        {phone&&<>
          <TrackSheet player={player} settings={settings} likedIds={data.likedIds} action={handlePlayerAction} artist={setArtist} cache={cacheTracks}/>
          <PhoneNav miniVisible={!!player.current&&!phoneExpanded} settings={settings} profile={data.profile} view={view} go={v=>{setArtist('');setView(v)}}/>
          {player.current&&<PhonePlayer onExpanded={setPhoneExpanded} origin={waveActive?"Волна":origin} onSettings={openSettings} player={player} settings={settings} liked={data.likedIds.includes(player.current.id)} action={handlePlayerAction}/>}
        </>}
        {!phone && !lyricsOpen && view !== 'player' && player.current && (
          <MiniPlayer animate={animationsEnabled && settings.animations!=='none'}
            onSource={()=>player.current && handlePlayerAction('source',player.current)}
            settings={settings} shellRef={miniShell}
            player={player}
            liked={data.likedIds.includes(player.current.id)}
            onToggleLike={() => player.current && toggleLike(player.current)}
            onOpenFull={() => { previousView.current=view; setView('player'); }}
            onLyrics={() => changeStage(()=>setLyricsOpen(true))}
            progressStyle={settings.progressStyle}
            customCover={customCover}
            disliked={!!settings.hiddenWave?.[songKey(player.current)]}
            onDislike={()=>{
              const song=player.current;
              if(!song)return;
              const key=songKey(song);
              if(!settings.hiddenWave?.[key])return hideTrack(song);
              const hiddenWave={...settings.hiddenWave};
              delete hiddenWave[key];
              updateSettings({hiddenWave});
              notify('Трек снова доступен в рекомендациях','info');
            }}
            onEq={updateSettings}
          />
        )}
        {lyricsOpen && player.current && (
          <LyricsModal settings={settings} key={player.current.id}
            track={player.current}
            currentTime={player.currentTime}
            duration={player.duration || player.current.duration}
            onSeek={player.seek}
            onClose={() => changeStage(()=>setLyricsOpen(false))}
            player={player}
            liked={data.likedIds.includes(player.current.id)}
            onToggleLike={() => toggleLike(player.current!)}
            onAddToPlaylist={() => { if (player.current) setModal({ type: 'add', track: player.current }); }}
            customCover={customCover}
            visualizer={settings.customVisualizerEnabled ? settings.customVisualizer : ''}
          />
        )}
        <SearchOverlay settings={settings} change={updateSettings} library={data.tracks} onLike={toggleLike}
          open={searchOpen} hiddenSources={settings.hiddenSources}
          onClose={() => setSearchOpen(false)}
          query={searchQuery}
          onQuery={setSearchQuery}
          source={searchSource}
          onSource={setSearchSource}
          onPlay={(track,list)=>{
            const index=list.indexOf(track);
            playList(index<0?[track]:list,Math.max(0,index));
          }}
          onAdd={addSearchResult}
          likedIds={data.likedIds}
          currentId={player.current?.id ?? null}
        />

        {importOpen && (
          <ImportModal onLocal={window.api.scanLocal?importLocal:undefined} progress={importProgress}
            url={importUrl}
            onUrl={setImportUrl}
            onParse={() => void doImport(importUrl)}
            onSave={saveImport}
            onClose={() => { setImportOpen(false); setPreview(null); }}
            loading={importing}
            preview={preview}
          />
        )}
        {modal?.type === 'create' && <PlaylistModal mode="create" playlists={data.playlists} onClose={() => setModal(null)} onCreate={createPlaylist} />}
        {modal?.type === 'add' && <PlaylistModal mode="add" playlists={data.playlists} onClose={() => setModal(null)} onAdd={id => addToPlaylist(id, [modal.track])} onNew={() => setModal({type:'create', tracks:[modal.track]})} />}
        {menu && <MediaMenu menu={menu} likedIds={data.likedIds} current={player.current?.id}
          playlists={data.playlists} onAction={handleMenuAction} onClose={closeMenu}/>}
        </div>
        <ToastStack toasts={toasts} onDismiss={(id) => setToasts((items) => items.filter((item) => item.id !== id))} />
      </div>
    </PlayingId.Provider></Listening.Provider></I18nContext.Provider></Design.Provider></Backdrop.Provider></Presentation.Provider></DesktopMotion.Provider></MenuContext.Provider></ClipLibrary>
  );
}
