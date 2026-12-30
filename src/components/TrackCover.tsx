import lotusArtwork from '../assets/lotus.png';
import { CoverTilt, DesktopMotion } from './CoverTilt';
import { memo, useContext, useEffect, useRef, useState } from 'react';
import { fitYoutubeArtwork, localThumbnail, youtubeArtwork } from './youtubeArtwork';
import { cn } from '../utils';

/** Заглушка с фирменным лотосом для битых или отсутствующих обложек. */
export const FALLBACK_COVER = lotusArtwork;

/**
 * Обложка трека с каскадом фолбэков: исходный URL → локально закэшированная
 * копия (или умный поиск по «Артист - Трек») → заглушка с логотипом.
 * Битый значок картинки не показывается никогда.
 */
export const TrackCover = memo(function TrackCover({
  tilt = 'small',
  thumbnail=false,
  priority=false,
  src,
  artist,
  title,
  alt = '',
  className,
}: {
  tilt?: 'small' | 'large' | 'none';
  thumbnail?:boolean;
  priority?:boolean;
  src?: string;
  artist?: string;
  title?: string;
  alt?: string;
  className?: string;
}) {
  const small=thumbnail&&src?src
    .replace(/^(https:\/\/[^/]+\.mzstatic\.com\/.*\/)\d+x\d+(bb\.)/,'$1'+'160x160$2')
    .replace(/^(https:\/\/[^/]+\.sndcdn\.com\/.*)-t500x500\./,'$1-large.')
    .replace(/^(https:\/\/avatars\.yandex\.net\/.*\/)\d+x\d+$/,'$1'+'200x200'):src;
  const [current, setCurrent] = useState(small || '');
  const youtube=youtubeArtwork(small);
  const [rendered,setRendered]=useState<{original:string;url:string}>();
  const cropped=useRef('');
  const trimmed=rendered?.original===current&&cropped.current===rendered.url?rendered.url:'';
  useEffect(()=>()=>{if(cropped.current)URL.revokeObjectURL(cropped.current);cropped.current=''},[current]);
  const [plain,setPlain]=useState('');
  const [localArt,setLocalArt]=useState('');
  const generation=useRef(0);
  const stageRef = useRef(0); // 0 = оригинал, 1 = кэш/поиск, 2 = заглушка

  useEffect(() => {
    stageRef.current = 0;
    setPlain('');
    setLocalArt('');
    setCurrent(small || '');
    // Если обложки нет вовсе, но известен артист — ищем её по «Артист - Трек».
    if (!src && artist) {
      stageRef.current = 1;
      let cancelled = false;
      window.api.cacheCover({ artist, title })
        .then((cached) => { if (!cancelled && cached) setCurrent(cached); })
        .catch(() => { /* остаёмся на заглушке */ });
      return () => { cancelled = true; };
    }
    return undefined;
  }, [src, artist, title,small]);
  useEffect(()=>()=>{generation.current++},[src,artist,title,small]);

  const handleError = () => {
    if(small!==src&&current===small&&src){setCurrent(src);return}
    const request=generation.current;
    if(youtube&&current===small&&plain!==current){
      if('__TAURI_INTERNALS__' in window&&/^https:\/\/i\d*\.ytimg\.com\//.test(current)){
        localThumbnail(current).then(local=>{
          if(request!==generation.current)return;
          if(local?.startsWith('data:image/')){setLocalArt(local);setCurrent(local)}
          else setPlain(current);
        });
      }else setPlain(current);
      return;
    }
    if(current===localArt&&current&&small){setPlain(small);setCurrent(small);return}
    if (stageRef.current >= 2) return;
    if (stageRef.current === 1) {
      stageRef.current = 2;
      setCurrent(FALLBACK_COVER);
      return;
    }
    stageRef.current = 1;
    window.api.cacheCover({ url: src, artist, title })
      .then((cached) => {
        if(request!==generation.current)return;
        if (cached && cached !== src) setCurrent(cached);
        else { stageRef.current = 2; setCurrent(FALLBACK_COVER); }
      })
      .catch(() => { if(request!==generation.current)return;stageRef.current = 2; setCurrent(FALLBACK_COVER); });
  };

  const desktop = useContext(DesktopMotion) !== null;
  const wrap = desktop && tilt !== 'none';
  const fit=youtube&&!!current&&(current===small||current===localArt);
  const imageClass = cn('cover-arrive object-cover', wrap ? 'block h-full w-full rounded-[inherit]' : className);
  // Playlist artwork can be a CSS gradient chosen in PlaylistModal, not an image URL.
  const image = src?.startsWith('linear-gradient(') ? (
    <span className={cn('block', imageClass)} style={{ backgroundImage: src }} aria-hidden="true"/>
  ) : (
    <img
      key={current===plain?'plain:'+current:current}
      crossOrigin={youtube&&plain!==current&&current===small?'anonymous':undefined}
      style={fit?{objectFit:'contain',backgroundSize:'100% 100%',backgroundRepeat:'no-repeat'}:undefined}
      onLoad={fit?e=>{
        if(trimmed)return;
        const image=e.currentTarget,frame=fitYoutubeArtwork(image,small!);
        if(!frame)return;
        frame.cropped?.then(blob=>{
          if(!blob||!image.isConnected||cropped.current)return;
          cropped.current=URL.createObjectURL(blob);
          setRendered({original:current,url:cropped.current});
        });
      }:undefined}
      src={trimmed || current || FALLBACK_COVER}
      alt={alt}
      draggable={false}
      loading={priority?'eager':'lazy'} decoding="async" fetchPriority={priority?'high':'low'}
      onError={handleError}
      className={imageClass}
    />
  );
  return wrap ? <CoverTilt className={className} large={tilt === 'large'}>{image}</CoverTilt> : image;
});
