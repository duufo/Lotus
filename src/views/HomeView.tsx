import {trackPress} from '../mobile/trackPress';
import {Releases} from '../mobile/Releases';
import {TrackStatus} from '../components/TrackStatus';
import {ChevronRight,ChevronUp} from '../components/lucide';
import {DailyTitle,WaveTuner} from '../components/WaveTuner';
import {playIntent} from '../hooks/playIntent';
import { useMediaMenu } from '../components/MediaMenu';
import { useContext } from 'react'
import { motion } from 'motion/react'
import { Presentation, response } from '../components/beta-ui/Presentation'
import ShinyText from '../components/ShinyText'
import { MagneticContent } from '../components/beta-ui/MagneticContent';
import {Billboard} from '../press/Discovery';
import {press} from '../press/Press';
import {Print} from '../press/Art';
import { useEffect, useRef, useState } from 'react';
import type { AppData, Track } from '../types';
import { useT } from '../i18n';
import { cn } from '../utils';
import { waveMarkets, defaultWaveTags, type WaveTags } from '../wave';
import { HalftoneWave } from '../components/HalftoneWave';
import { Recommendations } from '../components/Recommendations';
import { LotusIcon, ImportIcon, PauseIcon, PlayIcon, SparklesIcon } from '../components/icons';
import { TrackCover } from '../components/TrackCover';
import { ArtistAvatar } from '../components/ArtistAvatar';

export function HomeView({
  data,
  onStatistics,
  onImport,
  onPlayList,
  waveActive,
  waveTags,
  waveStarting,
  isPlaying,
  currentWaveTrack, getAnalyser,
  onStartWave,prepareWave,
  onStopWave,
  magnetic = false,
  showArtwork = true,
  animationsEnabled = true,
}: {
  data: AppData;
  onStatistics: () => void;
  onImport: (url: string) => void;
  onPlayList: (tracks: Track[], index: number) => void;
  waveActive: boolean;
  waveTags: WaveTags;
  waveStarting: boolean;
  isPlaying: boolean;
  getAnalyser?:()=>AnalyserNode|null;
  currentWaveTrack: Track | null;
  prepareWave?: (tags:WaveTags)=>Track|undefined;
  onStartWave: (tags: WaveTags) => void;
  onStopWave: () => void;
  magnetic?: boolean;
  showArtwork?: boolean;
  animationsEnabled?: boolean;
}) {
  const openMenu = useMediaMenu();
  const { t,lang } = useT();
  const presentation = useContext(Presentation)
  const tactile = presentation !== 'off' && animationsEnabled
  const [expanded,setExpanded]=useState(false);
  const [url, setUrl] = useState('');
  const tags = waveTags ?? defaultWaveTags;
  const { stats } = data;
  const ru=lang==="ru";
  const markets=waveActive&&currentWaveTrack?waveMarkets(currentWaveTrack):undefined;
  const chartLabel=markets&&(ru
    ? markets===1?'В твоём вкусе · хит в одной стране':`В твоём вкусе · в чартах ${markets} стран`
    : `For you · charting in ${markets} ${markets===1?'country':'countries'}`);

  const pointerRef = useRef({ x: 0, y: 0 });
  const glowRef = useRef<HTMLDivElement | null>(null);
  const handlePointerMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    pointerRef.current = { x, y };
    if (glowRef.current) glowRef.current.style.transform = `translate3d(${x * 26}px, ${y * 16}px, 0)`;
  };
  const handlePointerLeave = () => {
    pointerRef.current = { x: 0, y: 0 };
    if (glowRef.current) glowRef.current.style.transform = 'translate3d(0, 0, 0)';
  };

  const recent = data.recentTracks ?? [];
  const phone=!!globalThis.window?.lotusNative;
  const [releases,setReleases]=useState<Track[]>([]);
  const recentLimit = phone ? 4 : 20;
  const visibleRecent = recent.slice(0, expanded ? 30 : recentLimit);

  return (
    <div className="home-v2 relative h-full overflow-y-auto">
      <div className="relative mx-auto max-w-[1580px]">
        <div className="ph-logo hidden"><LotusIcon size={38}/></div>
        <div
          onMouseMove={handlePointerMove}
          onMouseLeave={handlePointerLeave}
          className={cn(
            'hero-v2 relative mb-6 flex flex-col transition-colors',
            waveActive && isPlaying && 'is-playing',
          )}
        >
          {!showArtwork ? null : press?<Print pointerRef={pointerRef} active={isPlaying} getAnalyser={getAnalyser} artwork={currentWaveTrack?.artwork||recent[0]?.artwork} animate={animationsEnabled}/>:<div className="pointer-events-none absolute inset-0 overflow-hidden rounded-card">
            <div ref={glowRef} className="absolute inset-0 transition-transform duration-300 ease-out">
              <div className="absolute -left-16 top-1/2 h-60 w-60 -translate-y-1/2 rounded-full bg-lime/[0.045] blur-3xl" />
              <div className="absolute bottom-0 right-1/3 h-40 w-64 rounded-full bg-violet-500/[0.05] blur-3xl" />
            </div>
            <HalftoneWave getAnalyser={getAnalyser} artwork={currentWaveTrack?.artwork||recent[0]?.artwork}
              animate={animationsEnabled}
              active={isPlaying}
              pointerRef={pointerRef}
              className="absolute inset-y-0 right-0 h-full w-[45%]"
            />
          </div>}

          <div className="relative z-10 flex min-w-0 flex-col">
            {press&&<div className="press-air"><LotusIcon size={19}/>
              {tactile ? <ShinyText text={ru?'Персональное радио':'Personal radio'} trigger="hover"
                color={presentation==='light'?'#373940':'#d6d8df'} shineColor={presentation==='light'?'#070811':'#ffffff'}
                glow={0} speed={0.78}/> : ru?'Персональное радио':'Personal radio'}</div>}
            <DailyTitle ru={ru}/>
            <p className="mt-3 text-sm font-bold text-dim">
              {chartLabel||t('home.wave.caption')}
            </p>
            {waveActive && currentWaveTrack && (
              <p className="mt-2 flex max-w-[360px] items-center gap-2 text-[11px]">
                <span className="shrink-0 font-bold text-accent">{isPlaying ? t('home.wave.playing') : t('home.wave.paused')}</span>
                <span className="truncate text-white/70"><span data-artist={currentWaveTrack.artist}>{currentWaveTrack.artist}</span> — {currentWaveTrack.title}</span>
              </p>
            )}
          </div>

          <div className="relative z-10 mt-auto flex items-center gap-3 pt-5">
            <motion.button whileTap={tactile ? {scale:0.96} : undefined} transition={response}
              {...playIntent(!waveActive&&prepareWave?()=>prepareWave(tags):undefined)}
              onClick={() => (waveActive ? onStopWave() : onStartWave(tags))}
              aria-label={waveActive&&isPlaying?t("common.pause"):t("home.wave.listen")} disabled={waveStarting}
              className="flex items-center gap-2 rounded-pill bg-white px-6 py-3 text-sm font-extrabold text-black transition hover:bg-lime disabled:opacity-60"
            >
              <MagneticContent enabled={magnetic} motion={animationsEnabled && !waveStarting}>
              {waveStarting
                ? <span className="spin-slow h-4 w-4 rounded-full border-2 border-black/20 border-t-black" />
                : waveActive&&isPlaying ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
              {waveStarting ? t('common.loading') : waveActive&&isPlaying ? t('common.pause') : t('home.wave.listen')}
              </MagneticContent>
            </motion.button>
            <WaveTuner data={data} value={tags} apply={onStartWave} label={t('home.wave.settings')} ru={ru} motion={animationsEnabled}/>
          </div>
        </div>

        <div className="mb-8">
          <Recommendations onReleases={phone?setReleases:undefined} data={data} tags={tags} onPlayList={onPlayList} starting={waveStarting} onMix={vibe=>{const next={...tags,vibe};onStartWave(next)}} />
        </div>

        <div className="recent-v2 mt-7">
          <div className="mb-4 flex items-center justify-between">
            <button className="text-2xl font-extrabold tracking-tight" disabled={recent.length<=recentLimit} onClick={()=>setExpanded(!expanded)}>{phone&&ru?'Недавнее':t('home.recent')} {recent.length>recentLimit && (expanded?<ChevronUp size={16} className="inline-block align-middle shrink-0"/>:<ChevronRight size={16} className="inline-block align-middle shrink-0"/>)}</button>
            <span className="text-[11px] text-dim">{recent.length} / 30</span>
          </div>
          {recent.length === 0 ? (
            <div className="rounded-card border border-dashed border-white/10 px-6 py-10 text-center">
              <p className="text-lg font-bold text-white">{ru?'Пока нет прослушиваний':'No recent plays'}</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-dim">{ru?'Запустите трек из поиска или медиатеки.':'Play a song from search or your library.'}</p>
            </div>
          ) : (
            <div className="grid" style={{'--recent-rows':Math.ceil(visibleRecent.length / 4)} as React.CSSProperties}>
              {visibleRecent.map((track,index) => (
                <button
                  key={track.id}
                  {...playIntent(track)} {...trackPress(track)} onContextMenu={event => openMenu?.(event, track)} onClick={() => onPlayList(recent,index)}
                  className="flex w-full items-center gap-3 rounded-row border border-white/[0.05] bg-panel/70 p-2.5 text-left hover:bg-panel2"
                >
                  <TrackCover tilt="none" src={track.artwork} artist={track.artist} title={track.title} className="h-12 w-12 shrink-0 rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-white">{track.title}</span>
                    <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-dim">
                      <ArtistAvatar name={track.artist} size={14} />
                      <span data-artist={track.artist} className="truncate">{track.artist}</span>
                    </span>
                  </span>
                  <TrackStatus track={track}/>
                </button>
              ))}
            </div>
          )}
        </div>
        {phone&&<Releases play={onPlayList} list={[...releases,...data.tracks.filter(t=>data.likedIds.includes(t.id)||data.settings.likedArtists?.includes(t.artist)),...recent].filter(t=>!data.settings.hiddenSources?.includes(t.source))}/>}
        <button className="listening-link"  onClick={onStatistics}>
          <span><b>{t('title.stats')}</b><small>{ru?'Время прослушивания':'Listening time'} · {Math.floor(stats.secondsListened/60)} {ru?'мин':'min'}</small></span>
          <span aria-hidden="true" className="spark-strip">{Object.entries(stats.dailyPlays??{}).sort().slice(-28).map(([key,n])=>
            <i key={key} style={{height:Math.min(100,12+Math.sqrt(n)*12)+'%'}}/>)}</span>
          <span aria-hidden="true"><ChevronRight size={22} className="inline-block align-middle shrink-0"/></span>
        </button>

        {press?<Billboard play={onPlayList}/>:<div className="mt-7 rounded-card border border-dashed border-white/10 bg-panel/40 p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-white">{t('home.quickImport')}</h2>
            <span className="text-[11px] text-dim">Spotify · Яндекс Музыка · SoundCloud</span>
          </div>
          <form
            className="flex gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (url.trim()) {
                onImport(url.trim());
                setUrl('');
              }
            }}
          >
            <input
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder={t('home.quickImportPlaceholder')}
              className="min-w-0 flex-1 rounded-pill border border-white/[0.07] bg-page/70 px-5 py-3.5 text-sm text-white outline-none placeholder:text-dim/70 focus:border-lime/50"
            />
            <button className="flex items-center gap-2 rounded-pill bg-lime px-6 text-sm font-extrabold text-ink transition hover:shadow-glow">
              <ImportIcon size={17} /> {t('home.transfer')}
            </button>
          </form>
        </div>}


      </div>
    </div>
  );
}
