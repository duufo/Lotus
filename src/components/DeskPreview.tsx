import {useRecordingLyrics} from '../recordingLyrics';
import { RubberSegment } from './beta-ui/RubberSegment'
import { createContext, useContext, useState, useMemo, useEffect } from 'react'
import type { PlayerApi } from '../hooks/usePlayer'
import { formatTime } from '../utils'
import { lyricRows, findActiveLine } from '../lyricRows'
import { WaveVisualizer } from './WaveVisualizer'
import { useReducedMotion } from './beta-ui/useReducedMotion'
import { PreviewDots } from './PreviewDots'
import { PauseIcon } from './icons'
import { VolumeSlider } from './VolumeSlider'
import { LotusTape } from '../press/Press'
import type { AppData } from '../types'
import { Jewel } from '../press/Press'
import { Wallpaper } from './Wallpaper'
import { TrackCover, FALLBACK_COVER } from './TrackCover'
import {
  PlayIcon,
  NextIcon,
  PrevIcon,
  HeartIcon,
  ShuffleIcon,
  RepeatIcon,
  VolumeIcon,
  DislikeIcon,
  QueueIcon,
  MicIcon,
  HomeIcon,
  LibraryIcon,
  SearchIcon,
} from './icons'
import { WaveProgress } from './WaveProgress'

export const PreviewPlayer = createContext<PlayerApi | null>(null)

export function DeskPreview({ data, tab, dots=true }: { data: AppData; tab: string; dots?: boolean }) {
  const player = useContext(PreviewPlayer)
  const reduced = useReducedMotion()
  const s = data.settings,
    ru = s.language !== 'en',
    track = player?.current ?? data.recentTracks?.[0] ?? data.tracks[0]
  const moving = !reduced && s.animations !== 'none'
  const deckPreview = tab === 'player' || tab === 'karaoke'
  const live = deckPreview && player?.current ? player : null
  const duration = live?.duration || track?.duration || 200
  const [position, setPosition] = useState(0.42)
  const [volume, setVolume] = useState(0.65)
  const progress = live?.progress ?? position
  const seconds = live?.currentTime ?? duration * position
  const {selected:text,prefs,offset}=useRecordingLyrics(track?{...track,duration}:undefined,live?.candidateId,tab==='karaoke'&&!!live&&!live.loading)
  const rows = useMemo(
    () => lyricRows(text?.synced ?? null, text?.plain ?? null, duration,prefs.estimate).lines,
    [text, duration,prefs.estimate],
  )
  const index = Math.max(0, text?.synced||prefs.estimate?findActiveLine(rows, seconds - (s.karaokeDelay ?? 0)-offset/1000):0)
  const sample = ru
    ? ['За окнами гаснут огни', 'Музыка звучит в тишине', 'Остаётся только ритм']
    : ['City lights are fading', 'Music fills the silence', 'Only the rhythm remains']
  const line = (n: number) => (rows.length ? rows[index + n]?.text || ' ' : sample[1 + n])
  const art = (s.customCoverEnabled && s.customCover) || track?.artwork || FALLBACK_COVER
  const title = track?.title || 'Midnight Drive',
    artist = track?.artist || 'Lotus Studio'
  const lyrics = tab === 'karaoke',
    mini = tab === 'mini',
    scene = tab === 'appearance' || tab === 'wallpaper'
  const deck = lyrics && s.karaokeDeck && s.karaokeDeck !== 'inherit' ? s.karaokeDeck : s.deck
  const meter = lyrics ? s.karaokeSpectrum : s.spectrum
  const keys = live ? (
    <RubberSegment actions className="proof-keys">
      <button
        aria-pressed={live.shuffle}
        aria-label={ru ? 'Перемешать' : 'Shuffle'}
        onClick={live.toggleShuffle}
      >
        <ShuffleIcon size={16} />
      </button>
      <button aria-label={ru ? 'Предыдущий' : 'Previous'} onClick={() => void live.previous()}>
        <PrevIcon size={18} />
      </button>
      <button
        aria-label={live.isPlaying ? (ru ? 'Пауза' : 'Pause') : ru ? 'Слушать' : 'Play'}
        onClick={() => void live.toggle()}
      >
        <span>{live.isPlaying ? <PauseIcon size={18} /> : <PlayIcon size={18} />}</span>
      </button>
      <button aria-label={ru ? 'Следующий' : 'Next'} onClick={() => void live.next()}>
        <NextIcon size={18} />
      </button>
      <button
        aria-pressed={live.repeat !== 'off'}
        aria-label={ru ? 'Повтор' : 'Repeat'}
        onClick={live.cycleRepeat}
      >
        <RepeatIcon one={live.repeat === 'one'} size={16} />
      </button>
    </RubberSegment>
  ) : deckPreview && track && player ? (
    <div className="proof-keys">
      <button onClick={() => void player.playTrack(track)}>
        <span>
          <PlayIcon size={16} />
          {ru ? 'Слушать' : 'Play'}
        </span>
      </button>
    </div>
  ) : (
    <div aria-hidden className="proof-keys">
      {(mini ? s.miniButtons?.shuffle !== false : true) && <ShuffleIcon size={14} />}{' '}
      {(!mini || s.miniButtons?.previous !== false) && <PrevIcon size={16} />}
      <span>
        <PlayIcon size={15} />
      </span>
      {(!mini || s.miniButtons?.next !== false) && <NextIcon size={16} />}
      {(!mini || s.miniButtons?.repeat !== false) && <RepeatIcon size={14} />}
    </div>
  )
  const seek = (
    <WaveProgress
      interactive={deckPreview}
      duration={duration}
      progress={progress}
      playing={!!live?.isPlaying && moving}
      onSeek={live?.seek ?? setPosition}
      variant={lyrics ? (s.karaokeProgress ?? 'line') : s.progressStyle}
    />
  )
  const label = (
    <div className="proof-name">
      <b title={title}>{title}</b>
      <small>{artist}</small>
    </div>
  )
  const vol = (
    <div className="proof-volume">
      <VolumeIcon size={13} />
      <VolumeSlider
        settings={s}
        value={live ? (live.muted ? 0 : live.volume) : volume}
        onChange={live?.setVolume ?? setVolume}
      />
    </div>
  )
  const layout = s.miniLayout === 'studio' ? 'classic' : s.miniLayout || 'classic'
  const modes: readonly string[] = s.miniModes ?? ['fill']
  return (
    <div
      className="proof"
      data-proof={tab}
      data-deck={deck}
      inert={!deckPreview}
      aria-hidden={!deckPreview}
      data-preview={deckPreview || undefined}
    >
      {deckPreview && (
        <small className="proof-caption">
          {live ? (ru ? 'Предпросмотр' : 'Preview') : ru ? 'Демонстрация' : 'Demo'}
          {lyrics && !rows.length && (ru ? ' · Пример текста' : ' · Sample lyrics')}
        </small>
      )}
      {lyrics ? (
        <div
          className="proof-scene absolute inset-0 -z-10"
          data-scene={!moving ? 'still' : (s.karaokeScene ?? 'float')}
          style={
            {
              '--scene-speed': s.karaokeBackgroundSpeed ?? 1,
              '--karaoke-cover': 'url("' + art + '")',
              '--karaoke-blur': (s.karaokeBackgroundBlur ?? 22) * 0.33 + 'px',
            } as React.CSSProperties
          }
        >
          <div className="karaoke-artwork">
            <div className="karaoke-reflection" />
          </div>
        </div>
      ) : (
        <Wallpaper s={s} small />
      )}
      {dots && <PreviewDots animate={moving} accent={s.accentColor}/>}
      {scene ? (
        <div className="proof-home">
          <div>
            <HomeIcon size={17} />
            <LibraryIcon size={17} />
            <SearchIcon size={17} />
          </div>
          <section>
            <small>LOTUS　 /　 {ru ? 'ПЕРСОНАЛЬНОЕ РАДИО' : 'PERSONAL RADIO'}</small>
            <strong>{ru ? 'Моя волна' : 'My wave'}</strong>
            <span>
              <PlayIcon size={13} />
              {ru ? 'Слушать' : 'Listen'}
            </span>
          </section>
          <div className="proof-art">
            <Jewel art={art} />
          </div>
          <footer>
            <TrackCover src={art} />
            {label}
            {keys}
            {vol}
          </footer>
        </div>
      ) : mini ? (
        <div
          className="proof-mini"
          data-ring={modes.includes('ring')}
          data-line={modes.includes('line')}
          data-layout={layout}
          data-fill={s.miniFill}
          style={{
            width: Math.max(58, s.miniWidth ?? (layout === 'classic' ? 100 : 94)) + '%',
            height: (s.miniHeight ?? 96) * 0.7,
            borderRadius: (s.miniRadius ?? (layout === 'classic' ? 0 : 36)) * 0.7,
            backgroundColor:
              s.miniFill === 'empty'
                ? 'transparent'
                : 'rgba(' +
                  (s.miniFill === 'color' ? 'var(--art-rgb)' : '23,23,26') +
                  ',' +
                  (s.miniOpacity ?? 86) / 100 +
                  ')',

          }}
        >
          {s.miniFill === 'blur' && <img className="proof-mist" src={art} alt="" />}
          {modes.includes('fill') && <i />}
          <TrackCover
            src={art}
            className={s.miniRound || layout === 'vinyl' ? 'rounded-full' : 'rounded-lg'}
          />
          {label}
          {s.miniButtons?.dislike !== false && <DislikeIcon size={14} />}
          {s.miniButtons?.like !== false && <HeartIcon size={15} />}
          <div>{keys}</div>
          {s.miniButtons?.lyrics !== false && <MicIcon size={14} />}
          {s.miniButtons?.queue !== false && <QueueIcon size={15} />}
          {s.miniButtons?.volume !== false && vol}
        </div>
      ) : (
        <div className="proof-deck">
          <div
            className="proof-art"
            style={{ borderRadius: deck === 'record' ? '50%' : lyrics ? (s.karaokeRadius ?? 26) * 0.45 : 12 }}
          >
            {s.coverStyle === 'cassette' ? (
              <LotusTape art={art} />
            ) : deck === 'record' || lyrics ? (
              <TrackCover src={art} />
            ) : (
              <Jewel art={art} />
            )}
            {s.customVisualizerEnabled && s.customVisualizer && (
              <img className="proof-overlay" src={s.customVisualizer} alt="" />
            )}
          </div>
          <section style={{ textAlign: s.titleAlign ?? 'center' }}>
            {label}
            {lyrics && (
              <div
                className="proof-lyrics"
                style={{ '--soft': (s.karaokeBlur ?? 4) * 0.5 + 'px' } as React.CSSProperties}
              >
                <span>{line(-1)}</span>
                <b>{line(0)}</b>
                <span>{line(1)}</span>
              </div>
            )}
            {meter !== 'off' && live && (
              <WaveVisualizer
                styleMode={meter}
                getAnalyser={live.getAnalyser}
                height={26}
                className="w-full"
                playing={moving && live.isPlaying}
              />
            )}
            {seek}
            <div className="proof-times">
              <small>{formatTime(seconds)}</small>
              <small>{formatTime(duration)}</small>
            </div>
            {keys}
            {(lyrics ? !(s.karaokeHideVolume ?? s.karaokeVolume === false) : s.karaokeVolume !== false) &&
              vol}
          </section>
        </div>
      )}
    </div>
  )
}
