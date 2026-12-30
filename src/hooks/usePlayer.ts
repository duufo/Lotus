import type {Intent} from './playIntent';
import {Standby} from './standby';
import {attachStream,feedFor,releaseUrl} from './fragmentFeed';
import {cachePlaying, cancelWrite, clearPlaybackCache} from './playbackCache';
import {watchForeground} from '../foreground';
import {hz,levels,speed} from '../tone';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AudioQuality, SourcePriority, Track } from '../types';

export type RepeatMode = 'off' | 'all' | 'one';

type Notify = (text: string, type?: 'success' | 'error' | 'info') => void;

export interface PlayerOptions {
  quickStart?: boolean;
  tempo?: number;
  eqBands?: number[];
  eqEnabled?:boolean;
  analyse?: boolean;
  onListen?: (artist:string, seconds:number)=>void;
  wave?: boolean;
  continueRadio?:(track:Track)=>void;
  signal?: (track: Track, value: 2 | 4 | -3, history?: Track[]) => Track[] | void;
  autoplay: boolean;
  crossfade: boolean;
  priority: SourcePriority;
  quality: AudioQuality;
  normalizeVolume: boolean;
  gapless: boolean;
  audioDeviceId: string;
  /** 3-полосный эквалайзер, дБ (-12..12). */
  eqBass: number;
  eqVocal: number;
  eqTreble: number;
}

const DEFAULT_OPTIONS: PlayerOptions = {
  autoplay: true,
  crossfade: false,
  priority: 'soundcloud',
  quality: 'high',
  normalizeVolume: false,
  gapless: true,
  audioDeviceId: '',
  eqBass: 0,
  eqVocal: 0,
  eqTreble: 0,
};

interface Normalizer {
  context: AudioContext;
  source: MediaElementAudioSourceNode;
  analyser: AnalyserNode;
  bands: BiquadFilterNode[];
  compressor: DynamicsCompressorNode;
  gain: GainNode;
}

export function usePlayer(
  onTrackPlayed: (track: Track) => void,
  notify: Notify,
  options: PlayerOptions = DEFAULT_OPTIONS,
) {
  const standby=useRef<Standby|null>(null);
  if(!standby.current)standby.current=new Standby();
  // During a handoff the outgoing source stays connected to the same EQ bus
  // until the prepared element actually starts. Only the new deck owns events.
  const outgoing=useRef<{audio:HTMLAudioElement;source?:MediaElementAudioSourceNode;timer?:number;ended?:()=>void}|null>(null);
  const [mixing,setMixing]=useState(false);
  const cacheKey=useRef<string|undefined>(undefined);
  const retire=useCallback(()=>{
    const deck=outgoing.current;
    if(!deck)return;
    outgoing.current=null;
    window.clearInterval(deck.timer);
    if(deck.ended)deck.audio.removeEventListener('ended',deck.ended);
    deck.audio.pause();
    deck.source?.disconnect();
    releaseUrl(deck.audio.src);
    deck.audio.removeAttribute('src');
    deck.audio.load();
    if(audioRef.current)audioRef.current.volume=volumeRef.current;
    setMixing(false);
  },[]);
  const switching=useRef(false);
  const resumeQueue=useRef<()=>void>(()=>{});
  const pendingTrack = useRef<Track|null>(null);
  const session = useRef<{track:Track; heard:number; last:number; rewarded:boolean} | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const queueRef = useRef<Track[]>([]);
  const indexRef = useRef(-1);
  const repeatRef = useRef<RepeatMode>('off');
  const shuffleRef = useRef(false);
  const alternatesRef = useRef<string[]>([]);
  const unavailable = useRef(new Set<string>());
  const pendingNative = useRef(false);
  const reconnect = useRef<null | (()=>void)>(null);
  const shuffleTarget = useRef(-1);
  const failureHandler = useRef<null | ((code:number)=>void)>(null);
  function invalidateNative(next?:Track){
    reconnect.current=null;
    pendingNative.current=false;
    failureHandler.current=null;
    requestRef.current++;
    window.dispatchEvent(new CustomEvent('lotus-cancel-stream',{detail:next?.id}));
  }
  function stopWaiting(){
    invalidateNative();
    audioRef.current?.pause();
    if(audioRef.current)audioRef.current.src='';
    setLoading(false);
    setIsPlaying(false);
  }
  useEffect(()=>{
    if(!window.lotusNative)return;
    const online=()=>reconnect.current?.();
    window.addEventListener('online',online);
    return ()=>{window.removeEventListener('online',online);invalidateNative()};
  },[]);
  const failedRequest=useRef(-1);
  function advanceUnavailable(){
    if(!optionsRef.current.wave||window.lotusNative||navigator.onLine===false)return false;
    const at=indexRef.current, list=queueRef.current, seen=unavailable.current;
    if(!list[at]||seen.size>=3)return false;
    seen.add(list[at].id);
    const next=list.findIndex((t,i)=>i>at&&!seen.has(t.id));
    if(next<0)return false;
    session.current=null;
    pendingTrack.current=null;
    void goToRef.current(next,true,false,true);
    return true;
  }
  function streamFailed(id:number){
    if(id!==requestRef.current || failedRequest.current===id)return;
    failedRequest.current=id;
    if(advanceUnavailable())return;
    setIsPlaying(false);
    notifyRef.current('Аудиопоток недоступен. Попробуйте другой трек.', 'error');
  }
  const retry=useRef<null|(()=>Promise<void>)>(null);
  const fallbackRef = useRef(0);
  const requestRef = useRef(0);
  const playedRef = useRef(onTrackPlayed);
  const notifyRef = useRef(notify);
  const goToRef = useRef<(index: number, autoplay: boolean, newList?:boolean, recovering?:boolean,direction?: -1|0|1) => Promise<void>>(async () => {});
  const optionsRef = useRef(options);
  const finishFade=useRef<(()=>void)|null>(null);
  const fadeRef = useRef<number | null>(null);
  const normalizerRef = useRef<Normalizer | null>(null);

  playedRef.current = onTrackPlayed;
  notifyRef.current = notify;
  optionsRef.current = options;

  const [queue, setQueue] = useState<Track[]>([]);
  const [direction,setDirection]=useState<-1|0|1>(0);
  const [index, setIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [desktopTime, setDesktopTime] = useState(0);
  // Media3 ticks only notify the visible progress widgets. Desktop retains its
  // existing React clock, including secondary windows.
  const [clock] = useState(() => {
    let time=0;
    const listeners=new Set<()=>void>();
    return {
      get:()=>time,
      subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}},
      publish(value:number){
        if(time===value)return;
        time=value;
        listeners.forEach(fn=>fn());
      }
    };
  });
  const nativeClock=window.lotusNative?clock:undefined;
  const setCurrentTime=nativeClock?.publish??setDesktopTime;
  const currentTime=nativeClock?.get()??desktopTime;
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [loading, setLoading] = useState(false);
  const [candidateId,setCandidateId]=useState('');
  const [via, setVia] = useState('');
  const [alternates, setAlternates] = useState<string[]>([]);
  const lastVolumeRef = useRef(0.8);
  const volumeRef = useRef(0.8);
  volumeRef.current = volume;
  const [sleepMode, setSleepModeState] = useState<'off' | '15' | '30' | '60' | 'track'>('off');
  const sleepRef = useRef<'off' | '15' | '30' | '60' | 'track'>('off');
  const sleepTimeoutRef = useRef<number | null>(null);
  const sleepEndRef = useRef<() => void>(() => {});
  sleepEndRef.current = () => { sleepRef.current = 'off'; setSleepModeState('off'); };

  const current = index >= 0 ? queue[index] ?? null : null;
  // Draw once per selection. The preview, automatic advance and Next share the draw.
  const randomOrder=shuffle&&!options.wave&&queue.length>1;
  const [draw,setDraw]=useState(Math.random);
  shuffleTarget.current=randomOrder ? (index+1+Math.floor(draw*(queue.length-1)))%queue.length : -1;
  const nextTrack=repeat==='one'?current??undefined:randomOrder?queue[shuffleTarget.current]:
    queue[index+1]??(!options.wave&&repeat==='all'?queue[0]:undefined);
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  const fadeTo = useCallback((audio: HTMLAudioElement, target: number, ms: number) => new Promise<void>((resolve) => {    if (fadeRef.current) window.clearInterval(fadeRef.current);
    finishFade.current?.();
    finishFade.current=resolve;
    const from = audio.volume;
    const steps = Math.max(1, Math.round(ms / 40));
    let step = 0;
    fadeRef.current = window.setInterval(() => {
      step += 1;
      audio.volume = Math.max(0, Math.min(1, from + ((target - from) * step) / steps));
      if (step >= steps) {
        if (fadeRef.current) window.clearInterval(fadeRef.current);
        fadeRef.current = null;
        finishFade.current=null;
        resolve();
      }
    }, 40);
  }), []);

  const [analysable, setAnalysable] = useState(false);
  const readPosition = useCallback(() => audioRef.current?.currentTime, []);
  const getAnalyser = useCallback(() => normalizerRef.current?.analyser ?? null, []);
  const directAudio = useRef<() => HTMLAudioElement>(() => audioRef.current!);
  const detachRef = useRef<(() => void) | null>(null);

  // Создаёт <audio> с обработчиками. Вынесено отдельно, чтобы можно было
  // заменить элемент, если Web Audio окажется несовместим с потоком.
  const createAudio = useCallback((prepared?:HTMLAudioElement): HTMLAudioElement => {
    const audio = prepared ?? window.lotusNative?.audio() ?? new Audio();
    if(!prepared)audio.preload = 'metadata';
    audio.volume = volumeRef.current;

    let visible=true, lastPaint=0;
    const unwatch=watchForeground(active=>{
      visible=active;
      if(active)setCurrentTime(audio.currentTime);
    });
    const onSeeked = () => window.lotusMedia?.position(audio.currentTime, true);
    const onTime = () => {
      if(switching.current)return;
      window.lotusMedia?.position(audio.currentTime, false);
      // Keep time labels current on a second screen without repainting a hidden window.
      if(visible || (!document.hidden && performance.now()-lastPaint>=1000)){
        setCurrentTime(audio.currentTime);
        lastPaint=performance.now();
      }
      if(!visible&&!window.lotusNative)window.dispatchEvent(new CustomEvent('lotus-tick',{detail:audio.currentTime}))
      const entry = session.current;
      if (!entry) return;
      const delta = audio.currentTime - entry.last;
      entry.last = audio.currentTime;
      if (!audio.seeking && delta>0 && delta<2) {
        entry.heard += delta;
        if(entry.heard>3&&unavailable.current.size)unavailable.current.clear();
        optionsRef.current.onListen?.(entry.track.artist, delta/(audio.playbackRate||1));
      }
      if (!entry.rewarded && audio.duration>0 && entry.heard > .8*audio.duration) {
        entry.rewarded = true;
        optionsRef.current.signal?.(entry.track,2);
      }
    };
    const onMeta = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const onPlay = () => {
      if(window.lotusNative){pendingNative.current=false;setLoading(false)}
      setIsPlaying(true);
      const track = pendingTrack.current;
      if (!track) return;
      pendingTrack.current = null;
      session.current = {track,heard:0,last:0,rewarded:false};
      playedRef.current(track);
    };
    const onPause = () => { retire(); setIsPlaying(false) };
    const onEnded = () => {
      if(switching.current)return;
      session.current = null;
      // Таймер сна «до конца трека»: не идём дальше по очереди.
      if (sleepRef.current === 'track') {
        sleepEndRef.current();
        setIsPlaying(false);
        return;
      }
      const mode = repeatRef.current;
      const list = queueRef.current;
      const at = indexRef.current;
      if (mode === 'one' && at >= 0) {
        pendingTrack.current = list[at] ?? null;
        if(list[at])optionsRef.current.signal?.(list[at],4);
        audio.currentTime = 0;
        void audio.play().catch(() => setIsPlaying(false));
        return;
      }
      if (at < 0 || !list.length) return;
      if(shuffleTarget.current>=0&&(optionsRef.current.autoplay||mode==='all')){
        void goToRef.current(shuffleTarget.current,true);
      } else if (at < list.length - 1) {
        if (optionsRef.current.wave || optionsRef.current.autoplay || mode === 'all') void goToRef.current(at + 1, true);
        else setIsPlaying(false);
      } else if (!optionsRef.current.wave && mode === 'all') {
        void goToRef.current(0, true);
      } else {
        setIsPlaying(false);
        if (!optionsRef.current.wave && list[at]) optionsRef.current.continueRadio?.(list[at]);
      }
    };
    const onError = () => {
      if(audio!==audioRef.current||!audio.src)return;
      standby.current!.forget();
      retire();
      cancelWrite();
      const feed=feedFor(audio);
      if(feed){
        const position=audio.currentTime;
        releaseUrl(audio.src);
        audio.src=feed.original;
        if(position>0)audio.currentTime=position;
        audio.volume=volumeRef.current;
        void audio.play().catch(()=>{if(audio===audioRef.current&&!audio.error)setIsPlaying(false)});
        return;
      }
      if(audio.src.startsWith('blob:')&&cacheKey.current){
        releaseUrl(audio.src);
        void clearPlaybackCache(cacheKey.current).catch(()=>{});
      }
      const mediaError = audio.error;
      if(window.lotusNative){
        failureHandler.current?.(mediaError?.code??0);
        return;
      }
      const url = audio.currentSrc || audio.src;
      void window.api.logAudioError({
        message: `audio.onerror: ${mediaError ? `${mediaError.code} ${mediaError.message ?? ''}`.trim() : 'неизвестная ошибка'}`,
        url,
        code: mediaError?.code,
      });
      // Retry an anonymous network request directly if the CDN changed its CORS policy.
      if (audio.crossOrigin === 'anonymous' && /^https?:/.test(url) && !url.startsWith('http://127.0.0.1:')) {
        const direct = directAudio.current();
        direct.removeAttribute('crossorigin');
        direct.src = url;
        void direct.play().catch(() => setIsPlaying(false));
        return;
      }
      const alternatives = alternatesRef.current;
      if (fallbackRef.current < alternatives.length) {
        const nextUrl = alternatives[fallbackRef.current++]!;
        const position=audio.currentTime;
        const direct=window.lotusNative||nextUrl.startsWith('media://')?audio:directAudio.current();
        if(nextUrl.startsWith('media://'))direct.crossOrigin='anonymous';
        else direct.removeAttribute('crossorigin');
        direct.src=nextUrl;
        void direct.play().then(()=>{if(window.lotusNative&&direct.src===nextUrl&&position>0)direct.currentTime=position}).catch(() => setIsPlaying(false));
        return;
      }
      const recover=retry.current;
      if(recover){retry.current=null;void recover();return}
      streamFailed(requestRef.current);
    };

    const retryFromSession=()=>{if(audio.error)void goToRef.current(indexRef.current,true)};
    audio.addEventListener('retry', retryFromSession);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('seeked', onSeeked);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('durationchange', onMeta);
    audio.addEventListener('playing', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    if(!window.lotusNative){
      audio.preservesPitch=true;
      audio.defaultPlaybackRate=audio.playbackRate=speed(optionsRef.current.tempo);
    }
    if(window.lotusNative)audio.playbackRate=speed(optionsRef.current.tempo);
    audioRef.current = audio;
    detachRef.current = () => {
      unwatch();
      audio.removeEventListener('retry', retryFromSession);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('seeked', onSeeked);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('durationchange', onMeta);
      audio.removeEventListener('playing', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
    return audio;
  }, []);

  useEffect(() => {
    createAudio();
    return () => {
      retire();
      cancelWrite();
      releaseUrl(audioRef.current?.src);
      standby.current?.reset();
      requestRef.current++;
      const audio = audioRef.current;
      detachRef.current?.();
      detachRef.current = null;
      audio?.pause();
      if (audio) audio.src = '';
      audioRef.current = null;
      if (sleepTimeoutRef.current !== null) window.clearTimeout(sleepTimeoutRef.current);
      if(fadeRef.current!==null)window.clearInterval(fadeRef.current);
      finishFade.current?.();
      const node = normalizerRef.current;
      normalizerRef.current = null;
      try { void node?.context.close(); } catch { /* контекст мог быть уже закрыт */ }
    };
  }, [createAudio]);

  // Для потока без CORS нужен элемент, не привязанный к MediaElementSource.
  const resetGraph = useCallback(() => {
    const old = audioRef.current!;
    setAnalysable(false);
    if (!normalizerRef.current) return old;
    detachRef.current?.();
    detachRef.current = null;
    try {
      old.pause();
      old.removeAttribute('src');
      old.load();
    } catch { /* элемент мог быть уже разрушен */ }

    const node = normalizerRef.current;
    normalizerRef.current = null;
    if (node) {
      try {
        node.source.disconnect();
        node.compressor.disconnect();
        node.gain.disconnect();
        void node.context.close();
      } catch { /* ignore */ }
    }

    const fresh = createAudio();
    fresh.volume = volumeRef.current;
    void (fresh as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> })
      .setSinkId?.(optionsRef.current.audioDeviceId || '')
      .catch(() => {});
    return fresh;
  }, [createAudio]);
  directAudio.current = resetGraph;


  const resumeAudio = useCallback(() => {
    void normalizerRef.current?.context.resume().catch(() => {});
  }, []);

  // Таймер сна: плавно гасим звук и ставим на паузу (15/30/60 минут или до конца трека).
  const fadeOutAndPause = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if(window.lotusNative&&pendingNative.current){stopWaiting();return}
    await fadeTo(audio, 0, 2500);
    audio.pause();
    audio.volume = volumeRef.current;
  }, [fadeTo]);

  const setSleepMode = useCallback((mode: 'off' | '15' | '30' | '60' | 'track') => {
    sleepRef.current = mode;
    setSleepModeState(mode);
    if (sleepTimeoutRef.current !== null) {
      window.clearTimeout(sleepTimeoutRef.current);
      sleepTimeoutRef.current = null;
    }
    if (mode === '15' || mode === '30' || mode === '60') {
      sleepTimeoutRef.current = window.setTimeout(() => {
        void fadeOutAndPause().then(() => sleepEndRef.current());
      }, Number(mode) * 60000);
    }
  }, [fadeOutAndPause]);

  useEffect(() => {
    if (!window.lotusMedia || !navigator.mediaDevices) return;
    const reconnect = async () => {
      const preferred = optionsRef.current.audioDeviceId;
      if (!preferred) return;
      const outputs = await navigator.mediaDevices.enumerateDevices();
      const id = outputs.some(d => d.kind==='audiooutput' && d.deviceId===preferred) ? preferred : '';
      const sink = (normalizerRef.current?.context ?? audioRef.current) as {setSinkId?:(id:string)=>Promise<void>} | null;
      await sink?.setSinkId?.(id);
    };
    const changed = () => void reconnect().catch(()=>{});
    navigator.mediaDevices.addEventListener('devicechange', changed);
    return () => navigator.mediaDevices.removeEventListener('devicechange', changed);
  }, []);

  // Вывод звука на выбранное устройство (setSinkId).
  useEffect(() => {
    const audio = audioRef.current as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (!audio?.setSinkId) return;
    audio.setSinkId(options.audioDeviceId || '').catch((error: Error) => {
      void window.api.logAudioError({ message: `setSinkId: ${error.message}`, code: 'sink' });
    });
  }, [options.audioDeviceId]);

  // The analyser shares the EQ chain, including when EQ and normalization are off.
  // Тумблер лишь плавно меняет параметры, не разрывая поток и не обнуляя gain.
  useEffect(()=>{
    const audio=audioRef.current;
    if(audio){if(!window.lotusNative)audio.defaultPlaybackRate=speed(options.tempo);audio.playbackRate=speed(options.tempo)}
  },[options.tempo]);
  useEffect(()=>{
    if(window.lotusNative)Object.assign(audioRef.current??{},{equalizer:levels(options)});
  },[options.eqEnabled,options.eqBands,options.eqBass,options.eqVocal,options.eqTreble]);
  const eqActive=levels(options).some(Boolean);
  const needsGraph = !window.lotusNative && analysable && (options.normalizeVolume || eqActive || options.analyse);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    // Пока ни нормализация, ни эквалайзер не включены и граф не создан, звук идёт напрямую.
    if (!needsGraph && !normalizerRef.current) return;
    let node = normalizerRef.current;
    if (!node) {
      try {
        const context = new AudioContext();
        const source = context.createMediaElementSource(audio);
        const analyser = context.createAnalyser();
        analyser.fftSize = 2048;
        analyser.smoothingTimeConstant = .72;
        analyser.maxDecibels = -18;
        const bands=hz.map((freq,i)=>{
          const band=context.createBiquadFilter();
          band.type=i===0?'lowshelf':i===hz.length-1?'highshelf':'peaking';
          band.frequency.value=Math.min(freq,context.sampleRate*.47);
          band.Q.value=1.35;
          return band;
        });
        const compressor = context.createDynamicsCompressor();
        const gain = context.createGain();
        // Источник → анализатор → бас → вокал → высокие → компрессор → громкость → выход.
        source.connect(analyser);
        analyser.connect(bands[0]);
        bands.forEach((band,i)=>band.connect(bands[i+1]??compressor));
        compressor.connect(gain);
        gain.connect(context.destination);
        // Нейтральное состояние по умолчанию — звук никогда не пропадает.
        compressor.threshold.value = 0;
        compressor.knee.value = 0;
        compressor.ratio.value = 1;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.25;
        gain.gain.value = 1;
        node = { context, source, analyser, bands, compressor, gain };
        normalizerRef.current = node;
      } catch (error) {
        void window.api.logAudioError({ message: `normalization: ${error instanceof Error ? error.message : String(error)}`, code: 'normalize' });
        return;
      }
    }

    const output = node.context as AudioContext & { setSinkId?: (id: string) => Promise<void> };
    void output.setSinkId?.(options.audioDeviceId || '').catch(() => output.setSinkId?.('').catch(()=>{}));
    const now = node.context.currentTime;
    const ramp = (param: AudioParam, target: number) => {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
      param.linearRampToValueAtTime(target, now + 0.35);
    };

    if (node.context.state !== 'running') void node.context.resume().catch(() => {});

    const gains=levels(options);
    node.bands.forEach((band,i)=>ramp(band.gain,gains[i]));

    if (options.normalizeVolume) {
      ramp(node.compressor.threshold, -18);
      ramp(node.compressor.knee, 12);
      ramp(node.compressor.ratio, 4);
      ramp(node.compressor.attack, 0.01);
      ramp(node.compressor.release, 0.25);
      ramp(node.gain.gain, 1.15); // makeupGain после компрессии
    } else {
      ramp(node.compressor.threshold, 0);
      ramp(node.compressor.ratio, 1);
      ramp(node.gain.gain, 1);
    }
  }, [needsGraph, options.eqEnabled, options.eqBands, options.audioDeviceId, options.normalizeVolume, options.eqBass, options.eqVocal, options.eqTreble]);


  useEffect(()=>{
    // A search selection can borrow the second deck between transitions.
    if(!options.quickStart||loading||mixing||window.lotusNative)return;
    let timer:ReturnType<typeof setTimeout>|undefined;
    let expire:ReturnType<typeof setTimeout>|undefined;
    let planned:Intent['choice']|undefined;
    let lastPointer=-Infinity;
    let borrowed=false;
    const reset=()=>{
      clearTimeout(timer);
      clearTimeout(expire);
      planned=undefined;
      if(borrowed)standby.current?.cancelNext();
      borrowed=false;
    };
    const prepare=(event:Event)=>{
      const {choice,delay,cancel}=(event as CustomEvent<Intent>).detail;
      if(cancel){
        if(choice===planned){clearTimeout(timer);planned=undefined}
        return;
      }
      if(delay>200&&Date.now()-lastPointer<2500)return; // pointer selection wins over suggestions
      if(delay<=200)lastPointer=Date.now();
      clearTimeout(timer);
      planned=choice;
      const run=()=>{
        if(document.hidden||navigator.onLine===false||switching.current)return;
        const track=typeof choice==='function'?choice():choice;
        if(!track||track.id===queueRef.current[indexRef.current]?.id)return;
        const active=audioRef.current;
        if(delay>0&&active&&!active.paused&&active.duration-active.currentTime<5)return;
        borrowed=true;
        standby.current!.warm(track,{...optionsRef.current,gapless:true});
        clearTimeout(expire);
        expire=setTimeout(()=>{reset();resumeQueue.current()},12000);
      };
      if(delay)timer=setTimeout(run,delay);
      else run();
    };
    window.addEventListener('lotus-play-intent',prepare);
    window.addEventListener('lotus-playback-reset',reset);
    document.addEventListener('visibilitychange',reset);
    return ()=>{
      window.removeEventListener('lotus-play-intent',prepare);
      window.removeEventListener('lotus-playback-reset',reset);
      document.removeEventListener('visibilitychange',reset);
      reset();
    };
  },[loading,mixing,options.quickStart,options.priority,options.quality,options.audioDeviceId]);

  resumeQueue.current=()=>{
    if(!isPlaying||loading||mixing)return;
    if(!nextTrack||nextTrack.id===current?.id||repeat==='one'){
      standby.current!.cancelNext();return;
    }
    if(!options.gapless&&!window.api.prefetchStream&&!(window.lotusNative&&options.quickStart))return;
    if(window.lotusNative&&options.quickStart===false)return;
    standby.current!.warm(nextTrack,window.lotusNative?{...optionsRef.current,gapless:true}:optionsRef.current);
  };
  useEffect(()=>{resumeQueue.current()},[nextTrack?.id,current?.id,isPlaying,loading,mixing,repeat,options.gapless,options.quickStart,options.priority,options.quality,options.audioDeviceId]);
  useEffect(()=>{
    const reset=()=>{cancelWrite();standby.current!.cancelNext();standby.current!.forget()};
    window.addEventListener?.('lotus-playback-reset',reset);
    return ()=>window.removeEventListener?.('lotus-playback-reset',reset);
  },[]);
  useEffect(()=>()=>{standby.current!.cancelNext();standby.current!.forget()},[options.gapless,options.priority,options.quality,options.audioDeviceId]);

  // timeupdate alone is too coarse at the boundary. Re-arm from the media
  // clock on seek/rate changes and use ended as the fallback for a cold deck.
  useEffect(()=>{
    const audio=audioRef.current;
    if(window.lotusNative||!audio||!isPlaying||loading||mixing||!options.gapless||
       !nextTrack||repeat==='one'||sleepMode==='track'||
       !(options.wave||options.autoplay||repeat==='all'))return;
    const target=randomOrder?shuffleTarget.current:index+1<queue.length?index+1:0;
    let timer:number|undefined;
    const schedule=()=>{
      window.clearTimeout(timer);
      if(audio.paused||audio.ended||audio.seeking||audio!==audioRef.current||
         !Number.isFinite(audio.duration)||audio.duration<=0)return;
      const left=(audio.duration-audio.currentTime)*1000/audio.playbackRate;
      const lead=options.crossfade?Math.min(700,audio.duration*200):30;
      if(left>lead){
        timer=window.setTimeout(schedule,Math.max(4,left-lead));
      }else if(left>0&&audio.readyState>=3&&indexRef.current===index&&
          queueRef.current[target]?.id===nextTrack.id&&sleepRef.current!=='track'&&
          standby.current?.ready(nextTrack,optionsRef.current)){
        session.current=null;
        void goToRef.current(target,true);
      }
    };
    const events=['playing','timeupdate','seeked','ratechange','durationchange'];
    events.forEach(name=>audio.addEventListener(name,schedule));
    schedule();
    return ()=>{
      window.clearTimeout(timer);
      events.forEach(name=>audio.removeEventListener(name,schedule));
    };
  },[isPlaying,loading,mixing,options.gapless,options.crossfade,options.wave,options.autoplay,
     nextTrack,index,queue,repeat,randomOrder,sleepMode]);

  const loadTrack = useCallback(async (track: Track, autoplay: boolean, selectedAt=performance.now()) => {
    retry.current=null;
    if(!window.lotusNative && fadeRef.current!==null){
      window.clearInterval(fadeRef.current);
      fadeRef.current=null;
      finishFade.current?.();
      finishFade.current=null;
    }
    retire();
    cancelWrite();
    const handoff=!window.lotusNative && autoplay && (optionsRef.current.gapless||optionsRef.current.quickStart||optionsRef.current.crossfade) &&
      !!audioRef.current && !audioRef.current.paused && !audioRef.current.ended;
    switching.current=handoff;
    if(audioRef.current&&!handoff){
      releaseUrl(audioRef.current.src);
      audioRef.current.pause();
      if(window.lotusNative)audioRef.current.src='';
      else if(audioRef.current.src){
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
      }
      setIsPlaying(false);
    }
    const requestId = ++requestRef.current;
    const audio = audioRef.current;
    setLoading(true);
    setCurrentTime(0);
    setCandidateId('');
    setDuration(track.duration || 0);
    setAlternates([]);
    alternatesRef.current = [];
    fallbackRef.current = 0;

    if(window.lotusNative && audio){
      const native=window.lotusNative;
      const active=()=>requestId===requestRef.current&&audioRef.current===audio;
      let attempts=0, position=0;
      const diagnostic=(message:string)=>void window.api.logAudioError({message:'stream '+track.source+' '+message,code:'stream'});
      const fail=(reason:string)=>{
        if(!active())return;
        failureHandler.current=null;
        setIsPlaying(false);
        if(track.source!=='local'&&navigator.onLine===false){
          pendingNative.current=true;
          setLoading(true);
          reconnect.current=()=>{
            reconnect.current=null;
            attempts=0;
            void start();
          };
          notifyRef.current('Нет интернета. Продолжим после подключения.','info');
          return;
        }
        pendingNative.current=false;
        setLoading(false);
        audio.src='';
        session.current=null;
        if(track.source==='yandex'){
          diagnostic('unavailable');
          const message=/авторизаци|входа|подписка/i.test(reason)?'Для воспроизведения нужен вход или подписка.':
            /соединени|timeout|долго не отвечает/i.test(reason)?'Сервис не отвечает.':'Не удалось найти доступную запись для этого трека Яндекс Музыки.';
          notifyRef.current(message+' Нажмите ▶ для повтора.','error');
          return;
        }
        const seen=unavailable.current;
        seen.add(track.id);
        const list=queueRef.current, at=indexRef.current;
        const candidates=list.map((_,i)=>i).filter(i=>!seen.has(list[i].id));
        const shuffled=shuffleRef.current&&!optionsRef.current.wave;
        const pick=shuffled ? (candidates.includes(shuffleTarget.current)?shuffleTarget.current:
          candidates[Math.floor(Math.random()*candidates.length)]) :
          candidates.find(i=>i>at)??(!optionsRef.current.wave&&repeatRef.current==='all'?candidates[0]:undefined);
        if(pick!==undefined){
          diagnostic('skip');
          void goToRef.current(pick,true,false,true);
          return;
        }
        const auth=/авторизаци|входа|подписка/i.test(reason);
        notifyRef.current((auth?'Проверьте вход или подписку.':'Нет доступных треков дальше в очереди.')+' Нажмите ▶ для повтора.','error');
      };
      async function start(){
        if(!active()||!audio)return;
        const attempt=attempts++;
        pendingNative.current=true;
        setLoading(true);
        try{
          const result=await window.api.resolveStream(track,optionsRef.current.priority,optionsRef.current.quality,attempt>0);
          if(!active())return;
          diagnostic('ready '+result.via);
          setCandidateId(result.candidateId||'');
          setVia(result.via.split(' · ')[0]);
          setAlternates(result.alternates);
          native.configure(track,!!result.hls,!!optionsRef.current.normalizeVolume,result.headers);
          if(!session.current)pendingTrack.current=track;
          audio.src=result.url;
          audio.volume=optionsRef.current.crossfade&&!attempt?0:volumeRef.current;
          failureHandler.current=code=>{
            if(!active()||attempts!==attempt+1)return;
            diagnostic('media '+code);
            failureHandler.current=null;
            position=audio.currentTime||position;
            if(track.source==='local'||navigator.onLine===false||attempts>=3){
              fail(code===401?'авторизация':'media');
              return;
            }
            pendingNative.current=true;
            setLoading(true);
            if(!attempt)void start();
            else window.setTimeout(start,350);
          };
          if(autoplay){
            await audio.play();
            if(!active()||attempts!==attempt+1||audio.error)return;
            if(position>0)audio.currentTime=position;
            if(optionsRef.current.crossfade&&!attempt)void fadeTo(audio,volumeRef.current,700);
          }else{pendingNative.current=false;setLoading(false)}
        }catch(error){
          if(!active()||attempts!==attempt+1)return;
          const reason=error instanceof Error?error.message:'';
          const temporary=/соединени|подключиться|HTTP 5\d\d|timeout|долго не отвечает/i.test(reason);
          diagnostic(temporary?'transient':'unavailable');
          if(!attempt&&temporary&&navigator.onLine!==false)window.setTimeout(start,350);
          else fail(reason);
        }
      }
      setVia('');
      await start();
      return;
    }

    try {
      const opts=optionsRef.current;
      const {id,result,audio:prepared}=await standby.current!.take(track,opts);
      if (requestId !== requestRef.current || !audioRef.current) {
        releaseUrl(prepared?.src??result.url);
        if(prepared){prepared.removeAttribute('src');prepared.load()}
        return;
      }
      switching.current=false;
      const resolvedAt=performance.now();
      cacheKey.current=id;
      const incomingDeck=prepared??(handoff?new Audio():undefined);
      if(incomingDeck){
        const previous=audioRef.current;
        const graph=normalizerRef.current;
        const source=graph?.context.createMediaElementSource(incomingDeck);
        if(!prepared&&opts.audioDeviceId)void incomingDeck.setSinkId?.(opts.audioDeviceId).catch(()=>{});
        detachRef.current?.();
        if(handoff){
          outgoing.current={audio:previous,source:graph?.source};
          setMixing(true);
        }else{
          previous.pause();
          graph?.source.disconnect();
        }
        if(graph&&source){
          source.connect(graph.analyser);
          graph.source=source;
        }
        createAudio(incomingDeck);
        if(Number.isFinite(incomingDeck.duration))setDuration(incomingDeck.duration);
      }
      standby.current!.remember(track,opts,result);
      setCandidateId(result.candidateId||'');
      setVia(result.via);
      setAlternates(result.alternates);
      alternatesRef.current = result.alternates;
      // Локальный media:// отдаётся с CORS-заголовками, поэтому его можно
      // безопасно пропускать через Web Audio (нормализацию).
      const safe = result.url.startsWith('media://') || Boolean(result.cors);
      if (safe) { if(audioRef.current.crossOrigin!=='anonymous')audioRef.current.crossOrigin = 'anonymous'; }
      else resetGraph().removeAttribute('crossorigin');
      setAnalysable(safe);
      pendingTrack.current = track.pinned ? queueRef.current[indexRef.current] : track;
      retry.current=async function recover(){
        const position=audioRef.current?.currentTime||0;
        setLoading(true);
        try{
          const other=await window.api.resolveStream(track,/SoundCloud/i.test(result.via)?'youtube':'soundcloud',optionsRef.current.quality,true);
          if(!audioRef.current||requestId!==requestRef.current)return;
          const safe=other.cors || other.url.startsWith('media://');
          const target=safe?audioRef.current:resetGraph();
          setAnalysable(!!safe);
          setCandidateId(other.candidateId||'');
          setVia(other.via);
          alternatesRef.current=other.alternates;
          fallbackRef.current=0;
          setAlternates(other.alternates);
          window.lotusNative?.configure(track,!!other.hls,!!optionsRef.current.normalizeVolume,other.headers);
          if(other.cors || other.url.startsWith('media://'))target.crossOrigin='anonymous';
          else target.removeAttribute('crossorigin');
          target.src=other.url;
          target.load();
          if(position>0&&!window.lotusNative)target.currentTime=position;
          await target.play();
          if(position>0&&window.lotusNative&&requestId===requestRef.current)target.currentTime=position;
        }catch(error){
          if(!audioRef.current?.error || !alternatesRef.current.length)streamFailed(requestId);
        }finally{
          if(requestId===requestRef.current)setLoading(false);
        }
      };
      window.lotusNative?.configure(track,!!result.hls,!!optionsRef.current.normalizeVolume,result.headers);
      if(!prepared){
        attachStream(audioRef.current,result,track.duration);
      }
      if (autoplay) {
        resumeAudio();
        const incoming=audioRef.current;
        const blend=opts.crossfade && !!outgoing.current;
        incoming.volume=opts.crossfade?0:volumeRef.current;
        await incoming.play();
        if(requestId!==requestRef.current||incoming!==audioRef.current||incoming.paused)return;
        // Renderer timings include waiting for IPC. Audio output latency is
        // measured separately by the bench, after decoding.
        if(typeof performance.measure==='function'){
          const name='lotus:selection-to-playing';
          performance.clearMeasures(name);
          performance.measure(name,{start:selectedAt,detail:{
            resolveMs:resolvedAt-selectedAt,prepared:!!prepared,cached:result.cached,
            fragmented:!!result.fragmented,via:result.via
          }});
        }
        void cachePlaying(track,id,result,feedFor(incoming)?.complete).catch(()=>{});
        const deck=outgoing.current;
        if(blend&&deck){
          const start=performance.now();
          const duration=Math.max(1,Math.min(700,
            (deck.audio.duration-deck.audio.currentTime)*1000/deck.audio.playbackRate || 700));
          deck.timer=window.setInterval(()=>{
            const ratio=Math.min(1,(performance.now()-start)/duration);
            deck.audio.volume=volumeRef.current*(1-ratio);
            incoming.volume=volumeRef.current*ratio;
            if(ratio>=1||deck.audio.ended)retire();
          },16);
        }else if(deck && !deck.audio.ended &&
          (deck.audio.duration-deck.audio.currentTime)/deck.audio.playbackRate<=.04){
          // Let the final samples drain. A stalled outgoing deck must not
          // keep the standby slot occupied indefinitely.
          deck.ended=()=>{if(outgoing.current===deck)retire()};
          deck.audio.addEventListener('ended',deck.ended,{once:true});
          deck.timer=window.setTimeout(deck.ended,120);
        }else{
          retire();
          if(opts.crossfade)void fadeTo(incoming,volumeRef.current,700);
        }
      }

    } catch (error) {
      if (requestId !== requestRef.current || (audioRef.current?.src&&audioRef.current.error)) return;
      if(switching.current&&audioRef.current){
        switching.current=false;
        audioRef.current.pause();
        releaseUrl(audioRef.current.src);
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
      }
      retire();
      setIsPlaying(false);
      const message = error instanceof Error ? error.message
        : typeof error === 'string' && error.trim() ? error : 'Не удалось загрузить трек';
      void window.api.logAudioError({ message: `resolveStream: ${message}`, code: 'resolve' });
      if(!advanceUnavailable())notifyRef.current(message, 'error');
    } finally {
      if (requestId === requestRef.current) {switching.current=false;setLoading(false)}
    }
  }, [fadeTo, resetGraph, resumeAudio,createAudio]);

  const transitionId=useRef(0);
  const goTo = useCallback(async (nextIndex: number, autoplay: boolean, newList=false,recovering=false,direction:-1|0|1=1,explicitNext=false) => {
    const selectedAt=performance.now();
    if(shuffleRef.current)setDraw(Math.random());
    if(window.lotusNative)invalidateNative(queueRef.current[nextIndex]);
    if(!recovering)unavailable.current.clear();
    const transition=++transitionId.current;
    let track = queueRef.current[nextIndex];
    const entry = session.current;
    pendingTrack.current = null;
    session.current = null;
    if (explicitNext && !newList && !recovering && entry && track && track.id !== entry.track.id && !entry.rewarded && entry.heard < 15) {
      const revised=optionsRef.current.signal?.(entry.track,-3,
        !newList && optionsRef.current.wave && nextIndex===indexRef.current+1 ? queueRef.current.slice(0,nextIndex) : undefined);
      if(revised?.length){
        queueRef.current=[...queueRef.current.slice(0,nextIndex),...revised];
        setQueue(queueRef.current);
        track=revised[0];
      }
      if (!newList && optionsRef.current.wave && nextIndex === indexRef.current + 1) {
        const tail = queueRef.current.slice(nextIndex).filter(t=>t.artist.toLowerCase() !== entry.track.artist.toLowerCase());
        if (tail.length) {
          queueRef.current = [...queueRef.current.slice(0,nextIndex),...tail];
          setQueue(queueRef.current);
          track=tail[0];
        }
      }
    }
    if (!track) return;
    const audio = audioRef.current;
    if (window.lotusNative && optionsRef.current.crossfade && audio && !audio.paused && !audio.ended &&
        !standby.current!.ready(track,optionsRef.current)) {
      await fadeTo(audio, 0, 250);
    }
    if(transition!==transitionId.current)return;
    indexRef.current = nextIndex;
    // Keep rapid Next presses cumulative. Native already cancels in-flight calls.
    if(!window.lotusNative){
      await Promise.resolve();
      if(transition!==transitionId.current)return;
    }
    // Commit the visible index together with loading to avoid warming the wrong item.
    setDirection(direction);
    setIndex(nextIndex);
    await loadTrack(track, autoplay,selectedAt);
  }, [loadTrack, fadeTo]);

  goToRef.current = goTo;

  const playTrack = useCallback(async (track: Track, list?: Track[], position?: number) => {
    const target = list && list.length > 0 ? list : [track];
    const found = position !== undefined && target[position]?.id===track.id ? position : target.findIndex((item) => item.id === track.id);
    // Если контекст не содержит выбранный трек, ставим его первым, а не подменяем другим.
    const finalList = found >= 0 ? target : [track, ...target];
    queueRef.current = finalList;
    setQueue(finalList);
    await goTo(found >= 0 ? found : 0, true, true,false,0);
  }, [goTo]);

  const playAt = useCallback(async (target: number) => {
    if (target < 0 || target >= queueRef.current.length) return;
    await goTo(target, true,false,false,0);
  }, [goTo]);

  /** Меняет порядок треков в очереди (drag & drop), сохраняя текущий трек. */
  const moveInQueue = useCallback((from: number, to: number) => {
    const list = [...queueRef.current];
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return;
    const [item] = list.splice(from, 1);
    if (!item) return;
    list.splice(to, 0, item);
    queueRef.current = list;
    setQueue(list);
    let next = indexRef.current;
    if (next === from) next = to;
    else if (from < next && to >= next) next -= 1;
    else if (from > next && to <= next) next += 1;
    indexRef.current = next;
    setIndex(next);
  }, []);

  /** Очищает очередь, оставляя играющий трек (или всё, если ничего не играет). */
  const clearQueue = useCallback(() => {
    const currentTrack = queueRef.current[indexRef.current] ?? null;
    const list = currentTrack ? [currentTrack] : [];
    queueRef.current = list;
    setQueue(list);
    indexRef.current = currentTrack ? 0 : -1;
    setIndex(indexRef.current);
  }, []);

  const replaceTail=useCallback((at:number,id:string,tracks:Track[])=>{
    if(at!==indexRef.current||queueRef.current[at]?.id!==id)return;
    const updated=[...queueRef.current.slice(0,at+1),...tracks];
    queueRef.current=updated;
    setQueue(updated);
  },[]);

  /** Дописывает треки в очередь (используется «Моей волной»). */
  const append = useCallback((tracks: Track[]) => {
    if (!tracks.length) return;
    const existing = new Set(queueRef.current.map((item) => item.id));
    const fresh = tracks.filter((item) => !existing.has(item.id));
    if (!fresh.length) return;
    const merged = [...queueRef.current, ...fresh];
    queueRef.current = merged;
    setQueue(merged);
  }, []);

  const cancelSwitch=useCallback(()=>{
    if(!switching.current&&!outgoing.current)return;
    if(switching.current){
      requestRef.current++;
      standby.current!.reset();
      switching.current=false;
      const audio=audioRef.current;
      if(audio){
        audio.pause();
        releaseUrl(audio.src);
        audio.removeAttribute('src');
        audio.load();
      }
      setLoading(false);
      setIsPlaying(false);
    }
    retire();
  },[retire]);

  const toggle = useCallback(async () => {
    if(switching.current){cancelSwitch();return}
    const audio = audioRef.current;
    if (!audio) return;
    if (indexRef.current < 0 && queueRef.current.length > 0) {
      await goTo(0, true);
      return;
    }
    if (!current) return;
    if(window.lotusNative&&pendingNative.current){stopWaiting();return}
    if (audio.paused) {
      resumeAudio();
      if (!audio.src || audio.error) {unavailable.current.clear();await loadTrack(current, true)}
      else await audio.play().catch(() => notifyRef.current('Не удалось начать воспроизведение', 'error'));
    } else {
      audio.pause();
    }
  }, [current, goTo, loadTrack, resumeAudio]);

  const next = useCallback(async () => {
    const list = queueRef.current;
    if (!list.length) return;
    if (!optionsRef.current.wave && shuffleRef.current && list.length > 1) {
      if(shuffleTarget.current>=0){await goTo(shuffleTarget.current,true);return}
      let random = indexRef.current;
      while (random === indexRef.current) random = Math.floor(Math.random() * list.length);
      await goTo(random, true);
      return;
    }
    const at = indexRef.current + 1;
    if (at >= list.length) {
      if (!optionsRef.current.wave && repeatRef.current === 'all') await goTo(0, true);
      else if(window.lotusNative&&pendingNative.current)stopWaiting();
      else audioRef.current?.pause();
      return;
    }
    await goTo(at, true,false,false,1,true);
  }, [goTo]);

  const previous = useCallback(async () => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      if (session.current) session.current.last=0;
      audio.currentTime = 0;
      return;
    }
    const at = indexRef.current - 1;
    await goTo(at < 0 ? Math.max(0, queueRef.current.length - 1) : at, true,false,false,-1);
  }, [goTo]);

  const seek = useCallback((ratio: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;
    audio.currentTime = Math.max(0, Math.min(0.999, ratio)) * audio.duration;
    if (session.current) session.current.last=audio.currentTime;
    setCurrentTime(audio.currentTime);
  }, []);

  const setVolume = useCallback((value: number) => {
    retire();
    const safe = Math.max(0, Math.min(1, value));
    setVolumeState(safe);
    if (safe > 0) {
      lastVolumeRef.current = safe;
      setMuted(false);
    }
    if (audioRef.current) audioRef.current.volume = safe;
  }, []);

  const toggleMute = useCallback(() => {
    retire();
    if (muted) {
      setMuted(false);
      setVolume(lastVolumeRef.current || 0.8);
    } else {
      lastVolumeRef.current = volume || lastVolumeRef.current;
      setMuted(true);
      setVolumeState(0);
      if (audioRef.current) audioRef.current.volume = 0;
    }
  }, [muted, volume]);

  const toggleShuffle = useCallback(() => {
    setShuffle((value) => {
      shuffleRef.current = !value;
      return !value;
    });
  }, []);

  useEffect(()=>{
    if(options.wave&&repeatRef.current==='all'){
      repeatRef.current='off';
      setRepeat('off');
    }
  },[options.wave]);
  const cycleRepeat = useCallback(() => {
    setRepeat((value) => {
      const nextMode: RepeatMode = optionsRef.current.wave?(value==='one'?'off':'one'):value === 'off' ? 'all' : value === 'all' ? 'one' : 'off';
      repeatRef.current = nextMode;
      return nextMode;
    });
  }, []);

  useEffect(() => {
    if (!window.lotusMedia) return;
    const track = current && {
      id: current.id, artist: current.artist, title: current.title, album: current.album,
      artwork: current.artwork?.startsWith('data:') ? '' : current.artwork,
    };
    window.lotusMedia.update({
      track, duration, playing: isPlaying, volume, shuffle, repeat,
      rate: speed(options.tempo), hasQueue: queue.length > 0,
    });
  }, [current, duration, isPlaying, volume, shuffle, repeat, options.tempo, queue.length]);

  useEffect(() => window.lotusMedia?.subscribe(command => {
    const audio = audioRef.current;
    if (!audio) return;
    switch (command.action) {
      case 'show': window.dispatchEvent(new Event('lotus-show-track')); break;
      case 'play': if (audio.paused && !loading) void toggle(); break;
      case 'pause': cancelSwitch();audio.pause(); break;
      case 'toggle': void toggle(); break;
      case 'stop':
        cancelSwitch();
        if (loading) { requestRef.current++; standby.current!.reset(); setLoading(false); }
        audio.pause();
        seek(0);
        break;
      case 'next': void next(); break;
      case 'previous': if (queueRef.current.length) void previous(); break;
      case 'seek':
      case 'position': {
        const time = command.value + (command.action === 'seek' ? audio.currentTime : 0);
        if (time > audio.duration && command.action === 'seek') void next();
        else if (audio.duration > 0 && time <= audio.duration) seek(time / audio.duration);
        break;
      }
      case 'volume': setVolume(command.value); break;
      case 'shuffle': shuffleRef.current = command.value; setShuffle(command.value); break;
      case 'repeat': {
        const mode=optionsRef.current.wave&&command.value==='all'?'off':command.value;
        repeatRef.current=mode;
        setRepeat(mode);
        break;
      }
    }
  }), [toggle, next, previous, seek, setVolume, loading]);

  const restoreTrack = useCallback((track:Track)=>{
    if(queueRef.current.length||indexRef.current>=0)return
    queueRef.current=[track]
    indexRef.current=0
    setQueue(queueRef.current)
    setIndex(0)
    setDuration(track.duration||0)
  },[])
  return {
    restoreTrack,
    direction,
    nextTrack,
    readPosition,
    nativeClock,
    getAnalyser,
    current,
    queue,
    index,
    isPlaying,
    loading,
    currentTime,
    duration,
    progress,
    volume,
    muted,
    shuffle,
    repeat,
    via,
    candidateId,
    selectRecording:(version:Track)=>{
      if(current&&[current,...(current.versions??[])].some(item=>item.id===version.id)){
        void loadTrack({...version,pinned:true},true);
      }
    },
    alternates,
    playTrack,
    playAt,
    append,
    replaceTail,
    moveInQueue,
    clearQueue,
    sleepMode,
    setSleepMode,
    toggle,
    next,
    previous,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
  };
}

export type PlayerApi = ReturnType<typeof usePlayer>;
