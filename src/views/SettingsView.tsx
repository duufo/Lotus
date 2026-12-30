import {DiscordIcon,DiscordSettings,AboutCard} from '../desktop/Integration'
import {PlatformIcon} from '../components/PlatformIcon'
import {Hotkeys,OverlaySettings} from '../desktop/Settings'
import {MousePointer,AudioLines,CircleDot,ChevronRight,ChartColumn as NavChartBar, Database as NavDatabase, Settings as NavGearSix, Network as NavHardDrives, Headphones as NavHeadphones, Image as NavImage, Info as NavInfo, PanelsTopLeft as NavLayout, Search as NavMagnifyingGlass, MicVocal as NavMicrophoneStage, Palette as NavPalette, PictureInPicture2 as NavPictureInPicture, Orbit as NavPlanet, Play as NavPlay, SlidersHorizontal as NavSlidersHorizontal, Sparkles as NavSparkle, CircleUserRound as NavUserCircle, Disc3 as NavVinylRecord} from '../components/lucide';
import {ClipSettings} from '../components/LocalClip';
import { StatisticsView } from './StatisticsView';
import { DesktopMotion } from '../components/CoverTilt';
import HoldButton from '../components/HoldButton';
import StorageSwitch from '../components/SquishSwitch';
import { currentSettings } from '../settingsMigration'
import { PreviewDots } from '../components/PreviewDots'
import { useContext } from 'react';
import { ConsoleMode } from '../components/beta-ui/ConsoleMode';
import { useReducedMotion } from '../components/beta-ui/useReducedMotion';
import { SquishSwitch } from '../components/beta-ui/SquishSwitch';
import { RubberSegment } from '../components/beta-ui/RubberSegment';
import { Fader } from '../components/beta-ui/Fader';
import { GhostButton } from '../components/beta-ui/GhostButton';
import { Bench } from '../components/beta-ui/Bench';
import SpotlightCard from '../components/SpotlightCard';
import { JellyRadio } from '../components/beta-ui/JellyRadio';
import { WakeSettings } from '../components/WakeSettings';
import {AudioPanel} from '../mobile/AudioPanel';
import {PhoneSources} from '../mobile/PhoneExtras';
import {PhoneTheme} from '../mobile/PhoneTheme';
import {MiniStudio} from '../mobile/PhoneMini';
import {PlayerStudio} from '../mobile/PlayerStudio';
import { APP_FONTS, customFace, selectedFont } from '../fonts';
import {DeskPreview} from '../components/DeskPreview';
import {fitPhoto} from '../components/Wallpaper';
import {Studio} from '../press/Studio';
import {press} from '../press/Press';
import * as MiniIcons from '../components/icons';
const buttonIcons={
  like:MiniIcons.HeartIcon,dislike:MiniIcons.DislikeIcon,shuffle:MiniIcons.ShuffleIcon,
  previous:MiniIcons.PrevIcon,play:MiniIcons.PlayIcon,next:MiniIcons.NextIcon,repeat:MiniIcons.RepeatIcon,
  lyrics:MiniIcons.MicIcon,queue:MiniIcons.QueueIcon,source:MiniIcons.SourceIcon,sleep:MiniIcons.MoonIcon,
  tone:MiniIcons.SlidersIcon,mute:MiniIcons.VolumeMuteIcon,volume:MiniIcons.VolumeIcon,expand:MiniIcons.ExpandIcon
};
import {miniButtons,type MiniButton} from '../miniButtons';
import {TonePanel} from '../components/TonePanel';
import {SlidersIcon as ToneIcon} from '../components/icons';
import {Rail} from '../components/Rail';
import {ProxyPanel} from '../components/ProxyPanel';
import { ProfileBadge } from '../components/ProfileBadge';

import { CloseIcon } from '../components/icons';
import { Children, Fragment, isValidElement, useLayoutEffect, useRef, useEffect, useState } from 'react';
import type {
  Animations,
  AppData,
  AudioQuality,
  BackgroundStyle,
  ColorPreset,
  CornerRadius,
  CoverSize,
  EqPreset,
  FontWeight,
  ParticleEffect,
  PlaylistInsert,
  Profile,

  ProgressStyle,
  ResourceSaving,
  Settings,
  StorageInfo,
  Theme,
} from '../types';
import { useT } from '../i18n';
import { cn } from '../utils';
import { tasteClusters,period } from '../wave';
import { AccentPicker } from '../components/AccentPicker';
import { Avatar } from '../components/ProfileCard';
import { TrackCover } from '../components/TrackCover';
import {
  CheckIcon,
  ClockIcon,
  DiscIcon,
  GlobeIcon,
  ImageIcon,
  InfoIcon,
  LibraryIcon,
  LotusIcon,
  MoonIcon,
  PlusIcon,
  RefreshIcon,
  SettingsIcon,
  SlidersIcon,
  SparklesIcon,
  SunIcon,
  TrashIcon,
  UserIcon,
  VolumeIcon,
} from '../components/icons';

declare const __LOTUS_APK__:boolean;
const apkBuild=typeof __LOTUS_APK__!=='undefined'&&__LOTUS_APK__;
type Category = "discord"|"overlay"|"hotkeys"| "interface" | 'cover'|'orb'|'find'| 'tone' | 'player' | 'mini' | 'karaoke' | 'wallpaper' | 'proxy' | 'stats' | 'taste' | 'general' | 'audio' | 'storage' | 'appearance' | 'about';
type AppearanceTab = 'view' | 'player' | 'mini' | 'karaoke' | 'wallpaper';

import { version as APP_VERSION } from '../../package.json';
import { version as APK_VERSION } from '../../mobile/package.json';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 КБ';
  if (bytes >= 1073741824) return `${(bytes / 1073741824).toFixed(2)} ГБ`;
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} МБ`;
  return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (value: boolean) => void; label: string; hint?: string }) {
  const mode = useContext(ConsoleMode);
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="setting-switch flex w-full items-center gap-4 rounded-2xl px-4 py-3 text-left transition">
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-bold text-white">{label}</span>
        {hint && <span className="mt-0.5 block text-[11px] leading-relaxed text-dim">{hint}</span>}
      </span>
      <SquishSwitch checked={checked} animate={mode!=="still"}/>
    </button>
  );
}

function Slider({ reset, label, value, display, min, max, step = 1, onChange }: {
  label: string;
  value: number;
  display: string;
  reset?: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  if (useContext(ConsoleMode)!=='off') return <Fader {...{label,value,min,max,step,display,onChange,reset}}/>;
  return (
    <label className="setting-slider block">
      <span className="flex items-center justify-between text-[11px] font-bold text-dim">
        {label}
        <span className="font-pixel text-[9px] text-accent">{display}</span>
      </span>
      <Rail min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} className="mt-2.5 w-full" />
    </label>
  );
}

function Segmented<T extends string>({ value, options, onChange }: {
  value: T;
  options: Array<{ key: T; label: string; icon?: React.ReactNode }>;
  onChange: (value: T) => void;
}) {
  const mode = useContext(ConsoleMode);
  return <RubberSegment {...{value,options,onChange}} animate={mode!=='still'}/>;
}

function SettingsBlocks({children}:{children:React.ReactNode}) {
  const blocks:React.ReactNode[][]=[];
  function append(nodes:React.ReactNode) {
    Children.forEach(nodes,node=>{
      if(node==null)return;
      if(isValidElement<{children:React.ReactNode;className?:string}>(node)){
        if(node.type===Fragment||node.props.className==='deck-settings')return append(node.props.children);
        if(node.type===SectionTitle||node.props.className==='mini-options')blocks.push([]);
      }
      if(!blocks.length)blocks.push([]);
      blocks[blocks.length-1].push(node);
    });
  }
  append(children);
  return <>{blocks.map((block,i)=><section className="settings-block" key={i}>{Children.toArray(block)}</section>)}</>;
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-3 mt-7 text-[13px] font-extrabold text-white first:mt-0">{children}</h3>;
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="mb-3 text-[11px] leading-relaxed text-dim">{children}</p>;
}

function Row({ icon, label, detail, active, onClick, right }: {
  icon?: React.ReactNode;
  label: string;
  detail?: string;
  active?: boolean;
  onClick?: () => void;
  right?: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition',
        active ? 'bg-white/[0.08] text-white' : 'text-dim hover:bg-white/[0.05] hover:text-white',
      )}
    >
      {icon && <span className={cn('shrink-0', active && 'text-accent')}>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-bold">{label}</span>
        {detail && <span className="mt-0.5 block truncate text-[10px] text-dim">{detail}</span>}
      </span>
      {right}
      {active && !right && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />}
    </button>
  );
}

export function SettingsView({
  currentTrack,
  initialCategory="general",
  onClose,
  data,
  settings,
  storageInfo,
  onChange,
  onClearCache,
  onPlayList,
  onChooseCacheFolder,
  onRefreshStorage,
  onReset,
  onUpdateProfile,showProfile,
}: {
  showProfile?:()=>void;
  currentTrack?:import('../types').Track;
  initialCategory?: Category;
  onClose: () => void;
  data: AppData;
  settings: Settings;
  storageInfo: StorageInfo;
  onChange: (patch: Partial<Settings>) => void;
  onClearCache: () => void | Promise<void>;
  onPlayList?: (tracks: AppData['tracks'], index:number) => void;
  onChooseCacheFolder: () => void;
  onRefreshStorage: () => void;
  onReset: () => void;
  onUpdateProfile: (patch: Partial<Profile>) => void;
}) {
  const { t } = useT();
  const [category, setCategory] = useState<Category>(initialCategory);
  const [detail,details]=useState(false);
  const mobile=!!globalThis.window?.lotusNative;

  const bits = !mobile;
  const reduced = useReducedMotion();
  const active = useContext(DesktopMotion);
  const animate = bits && active !== false && !reduced && settings.animations!=='none';
  const [confirmReset, setConfirmReset] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [uploadError, setUploadError] = useState('');


  useEffect(() => {
    if(mobile||category!=='audio')return;
    const load = async () => {
      try {
        const list = await navigator.mediaDevices?.enumerateDevices?.() ?? [];
        setDevices(list.filter((device) => device.kind === 'audiooutput'));
      } catch { setDevices([]); }
    };
    void load();
    navigator.mediaDevices?.addEventListener?.('devicechange', load);
    return () => navigator.mediaDevices?.removeEventListener?.('devicechange', load);
  }, [category,mobile]);

  const pick = async (kind: 'background' | 'cover' | 'visualizer' | 'cursor' | 'thumb' | 'font') => {
    setUploadError('');
    try {
      const picked = kind === 'font' ? await window.api.pickFont() : await window.api.pickImage();
      if (!picked) return;
      if (kind === 'font') {
        await customFace(picked).load();
        onChange({ customFont: picked, fontFamily: 'custom' });
        return;
      }
      if (kind === 'background') onChange({ backgroundImage: await fitPhoto(picked,2560), background: 'image' });
      else if (kind === 'cover') onChange({ customCover: picked, customCoverEnabled: true });
      else if (kind === 'visualizer') onChange({ customVisualizer: picked, customVisualizerEnabled: true });
      else if (kind === 'cursor') onChange({ customCursor: picked, customCursorEnabled: true });
      else onChange({ customSliderThumb: picked, customSliderThumbEnabled: true });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : String(error));
    }
  };





  // Экспорт / импорт темы: все настройки одним JSON-файлом.
  const exportTheme = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'lotuscloud-theme.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const copyTheme = () => {
    void navigator.clipboard?.writeText(JSON.stringify(settings, null, 2));
  };

  const importTheme = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as Partial<Settings>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid theme');
      onChange(currentSettings(parsed));
    } catch {
      setUploadError('Не удалось прочитать файл темы');
    }
  };




  const currentFont = selectedFont(settings.fontFamily, settings.customFont);
  const [fontGroup, setFontGroup] = useState<(typeof APP_FONTS)[number]['group']>(
    APP_FONTS.find(font => font.key === currentFont.key)?.group ?? 'system'
  );


  const [query,setQuery]=useState('');
  const keywords:Record<Category,string>={
    interface:'шрифт оформление эффекты размер плотность скругление текст изображения экспорт импорт',
    tone:'скорость темп воспроизведения частоты бас пресеты вокал эквалайзер звук pitch speed eq',
    audio:'звук качество устройство громкость нормализация кроссфейд затухание бесшовное',
    player:'обложка пластинка перемотка визуализатор заголовок ползунок спектр',
    mini:'ширина кнопки таймер сна очередь сейчас играет дизлайк фон обложка макет высота радиус прогресс ползунок прозрачность',
    cover:'обложка диск стикер скорость корпус кассеты полупрозрачная фотопечать хром паспарту рамка глубина тени насыщенность скругление блики поворот по горизонтали вертикали',orb:'сфера волна рисунки фото',find:'поиск прозрачность',karaoke:'текст песни субтитры размытие скругление обложка перемотка ползунок громкость визуализатор',
    appearance:'фон интерфейса '+APP_FONTS.map(f=>f.label).join(' ')+' экспорт импорт css ползунок курсор кастом цвет тема акцент шрифт анимации размер плотность светлая тёмная',
    discord:'дискорд rich presence статус трек',overlay:'плавающий плеер позиция текст поверх окон',hotkeys:'сочетания бинды горячие клавиши',
    general:'запуск язык трей уведомления автозапуск обновления',
    storage:'кэш кеш место очистить загрузки история',
    wallpaper:'позиция по вертикали сбросить эффекты убрать фото фон картинка фото изображение размытие яркость насыщенность затемнение масштаб',taste:'артисты рекомендации жанры волна',
    stats:'прослушивания время треки',proxy:'сеть соединение socks5 адрес порт сервер',about:'версия разработчик lotus'
  };
  const english=settings.language==='en';
  const groups: Array<{ title: string; items: Array<{ key: Category; label: string; icon: React.ReactNode }> }> = [
    {
      title: english?'Listening':'Прослушивание',
      items: [
        ...(apkBuild||mobile?[]:[{key:'taste' as const,label:english?'Taste':'Вкус',icon:<NavSparkle size={18}/>}]),
        { key: 'stats', label: settings.language === 'en' ? 'Statistics' : 'Статистика', icon: <NavChartBar size={18} /> },
      ],
    },
    {
      title: t('settings.categories.app'),
      items: [
        { key: 'general', label: t('settings.cat.general'), icon: <NavGearSix size={18} /> },
        ...(apkBuild?[]:[{key:'hotkeys' as const,label:english?'Hotkeys':'Горячие клавиши',icon:<NavLayout size={18}/>},
        {key:'overlay' as const,label:english?'Overlay':'Оверлей',icon:<NavPictureInPicture size={18}/>},]),
        ...(!mobile&&!apkBuild&&window.api.discordRpc?[{key:'discord' as const,label:'Discord RPC',icon:<DiscordIcon/>}]:[]),
        { key: 'audio', label: t('settings.cat.audio'), icon: <NavHeadphones size={18} /> },
        { key:'tone',label:(english?"Equalizer & tempo":"Эквалайзер и темп"),icon:<NavSlidersHorizontal size={18}/> },
        { key: 'proxy', label: settings.language==='en'?'Network':mobile?'Сеть и подключение':'Прокси', icon:<NavHardDrives size={18}/> },
        { key: 'storage', label: t('settings.cat.storage'), icon: <NavDatabase size={18} /> },
      ],
    },
    {title:(english?"Interface":"Интерфейс"),items:[
      {key:'appearance',label:settings.language==='en'?'Theme':'Тема',icon:<NavPalette size={18}/>},
      {key:"wallpaper",label:english?"Background":"Фон",icon:<NavImage size={18}/>},
      {key:'player',label:(english?"Player":"Плеер"),icon:<NavPlay size={18}/>},
      ...(press?([{key:'cover',label:(english?"Cover art":"Обложка"),icon:<NavVinylRecord size={18}/>},{key:'orb',label:(english?"Sphere":"Сфера"),icon:<NavPlanet size={18}/>},{key:'find',label:(english?"Search":"Поиск"),icon:<NavMagnifyingGlass size={18}/>} ] as const):[]),
      {key:'karaoke',label:(english?"Karaoke":"Плеер караоке"),icon:<NavMicrophoneStage size={18}/>},
      {key:'mini',label:(english?"Mini player":"Мини-плеер"),icon:<NavPictureInPicture size={18}/>},
      
    ]},
    { title: t('settings.categories.info'), items: [{ key: 'about', label: t('settings.cat.about'), icon: <NavInfo size={18} /> }] },
  ];

  if(mobile){
    const [account,app,visual,info]=groups;
    const pickItems=(...ids:Category[])=>ids.flatMap(key=>groups.flatMap(g=>g.items).filter(i=>i.key===key));
    groups.splice(0,groups.length,
      {title:english?'Listening':'Прослушивание',items:[...pickItems('stats'),{key:'taste',label:english?'Taste':'Вкус',icon:<NavSparkle size={18}/>} ]},
      {...app,items:pickItems('general','audio','tone','storage','proxy')},
      {title:visual.title,items:[{key:'appearance',label:english?'Appearance':'Вид',icon:<NavPalette size={18}/>},...pickItems('player','mini','karaoke'),{key:'interface',icon:<NavLayout size={18}/>,label:english?'Gestures':'Жесты'}]},info);
    keywords.audio+=' источники apple music soundcloud piped фрагменты';
    keywords.player+=' стиль фон обложка ползунок эффекты значки плашки';
    keywords.general+=' прозрачность стекло нижняя панель';
    keywords.appearance='палитра цвет тема акцент светлая тёмная midnight amethyst lavender ocean emerald forest cherry rose sunset peach ice arctic graphite amoled coffee sand aurora indigo crimson mint '+(settings.phoneColors??[]).map(p=>p.name).join(' ');
  }
  const normalize=(text:string)=>text.toLowerCase().replaceAll('ё','е').replace(/[-–]/g,' ');
  // Read the same translated labels as the settings panels, once per search session.
  const indexRoot=useRef<HTMLDivElement>(null);
  const [index,setIndex]=useState<Record<string,string[]>|null>(null)
  const searching=!!query.trim()
  const labels=(root:Element)=>{
    const entries=new Map<string,HTMLElement>()
    for(const el of root.querySelectorAll<HTMLElement>('*')){
      if(el.closest('svg,.vc-sample,.dt-preview,.preview-grid,script,style,output'))continue
      const names=[el.getAttribute('aria-label'),el.getAttribute('title'),el.getAttribute('placeholder'),
        Array.from(el.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ')]
      for(const value of names){
        const label=value?.trim().replace(/\s+/g,' ')
        if(label&&label.length<=160&&/[a-zа-яё0-9]/i.test(label)&&!entries.has(label))entries.set(label,el)
      }
    }
    return entries
  }
  useLayoutEffect(()=>{
    if(!searching){setIndex(null);return}
    if(!indexRoot.current)return
    const entries:Record<string,string[]>={}
    for(const panel of Array.from(indexRoot.current.children)){
      entries[panel.getAttribute('data-tab')!]=Array.from(labels(panel).keys())
    }
    setIndex(entries)
  },[searching,settings.language])
  function openCategory(key:Category,hit?:string){
    const grid=input.current?.closest('.settings-grid')
    details(true)
    setCategory(key)
    if(!searching)return
    requestAnimationFrame(()=>{
      const panel=grid?.querySelector<HTMLElement>('.settings-work')
      if(!panel)return
      const el=hit?labels(panel).get(hit):undefined
      if(!el){panel.scrollTop=0;return}
      const row=el.closest<HTMLElement>('button,label,.setting-switch,[role=switch]')||el
      for(const parent of Array.from(panel.querySelectorAll('details')))if(parent.contains(row))parent.open=true
      row.scrollIntoView({block:'center',inline:'nearest'})
      row.animate?.([{backgroundColor:'rgb(var(--c-white) / .20)'},{backgroundColor:'transparent'}],{duration:1600})
    })
  }
  const words=normalize(query).trim().split(/\s+/)
  const results=groups.map(group=>({...group,items:group.items.flatMap(item=>{
    const title=normalize(item.label)
    const categoryMatch=words.every(word=>title.includes(word))
    const hits=searching&&!categoryMatch?(index?.[item.key]||[]).filter(label=>{
      const text=normalize(label)
      return words.every(w=>text.includes(w)||title.includes(w))&&words.some(w=>text.includes(w))
    }).sort((a,b)=>Number(normalize(b).startsWith(words[0]))-Number(normalize(a).startsWith(words[0]))):[]
    const matches=categoryMatch||words.every(word=>normalize(group.title+' '+item.label+' '+keywords[item.key]+' '+(index?.[item.key]||[]).join(' ')).includes(word))
    return hits.length?hits.map(hit=>({...item,hit})):matches?[{...item,hit:''}]:[]
  })})).filter(group=>group.items.length)
  if(searching)for(const group of results)group.items.sort((a,b)=>Number(!!b.hit)-Number(!!a.hit))
  if(searching)results.sort((a,b)=>Number(b.items.some(i=>!!i.hit))-Number(a.items.some(i=>!!i.hit)))
  const appearanceContent = (category:Category) => {
  const appearanceTab:AppearanceTab = category==='player'||category==='mini'||category==='karaoke'||category==='wallpaper'?category:'view';
    if(!['interface','appearance','wallpaper','player','karaoke','mini'].includes(category))return null;
    if (appearanceTab === 'view') return (
      <>
        <SectionTitle>Текст</SectionTitle><strong className="text-sm">Шрифт</strong>
        <Hint>По умолчанию используется Inter. Свой шрифт можно загрузить из файла до 8 МБ.</Hint>
        <div className="mb-3 flex flex-wrap gap-2">
          {([
            { key: 'system', label: 'Система' },
            { key: 'modern', label: 'Модерн' },
            { key: 'serif', label: 'Засечки' },
            { key: 'mono', label: 'Моно' },
          ] as const).map((group) => (
            <button
              key={group.key}
              onClick={() => setFontGroup(group.key)}
              className={cn('rounded-pill px-4 py-1.5 text-[11px] font-bold transition', fontGroup === group.key ? 'bg-white text-ink' : 'bg-white/[0.08] text-dim hover:text-white')}
            >
              {group.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {APP_FONTS.filter((font) => font.group === fontGroup).map((font) => (
            <button
              key={font.key}
              onClick={() => onChange({ fontFamily: font.key })}
              className={cn(
                'rounded-xl border px-3 py-3 text-center transition',
                currentFont.key === font.key ? 'bg-white/20' : 'bg-white/[0.06] hover:bg-white/10',
              )}
            >
              <span className="block text-[24px] leading-none text-white" style={{ ['--app-font' as string]: font.family }}>Аа Aa</span>
              <span className="mt-2 block truncate text-[10px] font-bold text-white">{font.label}</span>
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={() => void pick('font')} className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-[12px] font-bold text-dim transition hover:border-lime/40 hover:text-accent">
            <PlusIcon size={15} /> Загрузить .ttf / .otf / .woff2
          </button>
          {settings.customFont && <button type="button" aria-pressed={currentFont.key === 'custom'}
            onClick={() => onChange({fontFamily:'custom'})}
            className="setting-choice rounded-xl px-4 py-2 text-[12px] font-bold aria-pressed:bg-lime aria-pressed:text-ink">Свой шрифт</button>}
        </div>

        <div className="mt-6">
          <p className="text-[13px] font-extrabold text-white">Размер шрифта</p>
          <p className="mb-3 mt-0.5 text-[11px] text-dim">Текст и всё вокруг него станет крупнее или мельче</p>
          <Segmented<string>
            value={String(settings.fontSize)}
            onChange={(value) => onChange({ fontSize: Number(value) })}
            options={[12, 14, 16, 18, 20].map((size) => ({ key: String(size), label: size === 16 ? '16 Авто' : String(size) }))}
          />
        </div>

        <SectionTitle>Жирность шрифта</SectionTitle>
        <Segmented<FontWeight>
          value={settings.fontWeight}
          onChange={(fontWeight) => onChange({ fontWeight })}
          options={(['auto', '400', '500', '600', '700'] as FontWeight[]).map((key) => ({ key, label: key === 'auto' ? 'Авто' : key }))}
        />

        <SectionTitle>Форма</SectionTitle>
        <strong className="text-sm">Скругление углов</strong>
        <div className="shape-proof" data-radius={settings.cornerRadius}><PreviewDots secondary/>{[1,2,3,4,5].map(i=><i key={i}/>)}</div>
        <Segmented<CornerRadius>
          value={settings.cornerRadius}
          onChange={(cornerRadius) => onChange({ cornerRadius })}
          options={([
            { key: 'none', label: 'Нет' },
            { key: 'small', label: 'Маленькое' },
            { key: 'medium', label: 'Среднее' },
            { key: 'large', label: 'Большое' },
          ] as Array<{ key: CornerRadius; label: string }>)}
        />

        <div className="mt-4 space-y-4">
          {!mobile&&<><label className="flex items-center justify-between text-xs">Цвет обводки<input type="color" value={settings.borderTint||'#39393e'} onChange={e=>onChange({borderTint:e.target.value})}/></label>
          <button className="text-xs text-accent" onClick={()=>onChange({borderTint:''})}>Автоматический цвет рамок</button></>}
          <Toggle label="Показывать площадки" hint="Значок сервиса рядом с длительностью трека" checked={settings.showPlatforms!==false} onChange={showPlatforms=>onChange({showPlatforms})}/>
          <SectionTitle>Плотность списка</SectionTitle>
          <Segmented<'compact'|'normal'|'airy'> value={settings.density??'normal'} onChange={density=>onChange({density})} options={[{key:'compact',label:'Плотно'},{key:'normal',label:'Обычно'},{key:'airy',label:'Свободно'}]}/>
          {!mobile&&<div>
            <span className="text-[11px] font-bold text-dim">Обводка карточек</span>
            <div className="mt-2">
              <Segmented<string>
                value={String(settings.cardBorderWidth)}
                onChange={(value) => onChange({ cardBorderWidth: Number(value) })}
                options={[
                  { key: '0', label: 'Нет' },
                  { key: '1', label: 'Тонкая' },
                  { key: '2', label: 'Средняя' },
                ]}
              />
            </div>
          </div>}
        </div>

        <SectionTitle>Сетка и плотность</SectionTitle>
        <div className="space-y-4">
          <div>
            <span className="text-[11px] font-bold text-dim">Размер обложек в списках</span>
            <div className="mt-2">
              <Segmented<CoverSize>
                value={settings.coverSize}
                onChange={(coverSize) => onChange({ coverSize })}
                options={[
                  { key: 'compact', label: 'Компактный' },
                  { key: 'standard', label: 'Стандартный' },
                  { key: 'large', label: 'Крупный' },
                ]}
              />
            </div>
          </div>
          <div>
            <span className="text-[11px] font-bold text-dim">Карточек в витрине</span>
            <div className="mt-2">
              <Segmented<string>
                value={String(settings.shelfColumns)}
                onChange={(value) => onChange({ shelfColumns: Number(value) })}
                options={[
                  { key: '3', label: '3' },
                  { key: '4', label: '4' },
                  { key: '5', label: '5' },
                  { key: '6', label: '6' },
                ]}
              />
            </div>
          </div>
        </div>

        <SectionTitle>Эффекты на фоне</SectionTitle>
        <Segmented<ParticleEffect>
          value={settings.particleEffect}
          onChange={(particleEffect) => onChange({ particleEffect })}
          options={[
            { key: 'off', label: 'Выкл' },
            { key: 'snow', label: 'Снег' },
            { key: 'dust', label: 'Светлячки' },
            { key: 'petals', label: 'Лепестки лотоса' },
          ]}
        />
        {settings.particleEffect !== 'off' && (
          <div className="mt-4 grid grid-cols-2 gap-4">
            <Slider label="Скорость" value={settings.particleSpeed} display={`${settings.particleSpeed.toFixed(1)}×`} min={0.3} max={2.5} step={0.1} onChange={(particleSpeed) => onChange({ particleSpeed })} />
            <Slider label="Плотность" value={settings.particleDensity} display={`${settings.particleDensity}%`} min={10} max={100} onChange={(particleDensity) => onChange({ particleDensity })} />
          </div>
        )}
        <SectionTitle>Изображения интерфейса</SectionTitle>
        <Hint>Свои ассеты вместо стандартных. Нажмите «+», чтобы загрузить файл .png, .jpg или .gif.</Hint>
        <div className="space-y-2">
          {([
            { kind: 'cover' as const, label: 'Обложка', detail: 'Вместо обложек треков', enabled: settings.customCoverEnabled, value: settings.customCover, toggle: () => onChange({ customCoverEnabled: !settings.customCoverEnabled }) },
            { kind: 'visualizer' as const, label: 'Визуализатор', detail: 'На обложке, пока играет музыка', enabled: settings.customVisualizerEnabled, value: settings.customVisualizer, toggle: () => onChange({ customVisualizerEnabled: !settings.customVisualizerEnabled }) },
            { kind: 'cursor' as const, label: 'Курсор', detail: 'Вместо указателя мыши', enabled: settings.customCursorEnabled, value: settings.customCursor, toggle: () => onChange({ customCursorEnabled: !settings.customCursorEnabled }) },
          ]).filter(item=>!mobile||item.kind!=="cursor").map((item) => (
            <div key={item.kind} className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-panel2/50 p-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/[0.06] text-accent">
                {item.value?<img src={item.value} alt="" className="w-full h-full object-contain"/>:item.kind === 'cover' ? <DiscIcon size={18} /> : item.kind === 'visualizer' ? <AudioLines size={18} /> : item.kind === 'cursor' ? <MousePointer size={18} /> : <CircleDot size={18} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold text-white">{item.label}</span>
                <span className="mt-0.5 block truncate text-[10px] text-dim">{item.detail}</span>
              </span>
              <button
                onClick={item.toggle}
                className="setting-switch shrink-0" role="switch" aria-checked={item.enabled}
                aria-label={`${item.label}: ${item.enabled ? 'включено' : 'выключено'}`}
              >
                <SquishSwitch checked={item.enabled} animate={animate}/>
              </button>
              <button onClick={() => void pick(item.kind)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 text-dim transition hover:border-lime/40 hover:text-accent" aria-label={`Загрузить ${item.label}`}>
                <PlusIcon size={17} />
              </button>
            </div>
          ))}
        </div>
        {settings.customCover && settings.customCoverEnabled && <img src={settings.customCover} alt="" className="mt-3 h-16 w-16 rounded-xl object-cover" />}

        <SectionTitle>Тема: экспорт и импорт</SectionTitle>
        <Hint>Сохраните текущий вид в файл, перенесите на другой компьютер или вставьте свой CSS.</Hint>
        <div className="flex flex-wrap gap-2">
          <button onClick={exportTheme} className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-[12px] font-bold text-dim transition hover:border-lime/40 hover:text-accent">
            <DiscIcon size={14} /> Экспорт темы
          </button>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-[12px] font-bold text-dim transition hover:border-lime/40 hover:text-accent">
            <PlusIcon size={14} /> Импорт темы
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importTheme(file);
                event.target.value = '';
              }}
            />
          </label>
          <button onClick={copyTheme} className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-[12px] font-bold text-dim transition hover:border-lime/40 hover:text-accent">
            <RefreshIcon size={14} /> Скопировать код темы
          </button>
        </div>
        <label className="mt-4 block">
          <span className="text-[11px] font-bold text-dim">Свой CSS</span>
          <textarea
            value={settings.customCss}
            onChange={(event) => onChange({ customCss: event.target.value })}
            spellCheck={false}
            rows={6}
            placeholder={'.bg-panel { background: #101014; }'}
            className="mt-2 w-full resize-y rounded-xl border border-white/10 bg-page/70 px-3.5 py-3 font-mono text-[11px] leading-relaxed text-white outline-none placeholder:text-dim/50 focus:border-lime/50"
          />
        </label>
      </>
    );

    if (appearanceTab === 'player') return (
      <>
<div className="deck-settings">{!mobile&&<><SectionTitle>Стиль плеера</SectionTitle><Segmented<NonNullable<Settings["deck"]>> value={settings.deck==='record'?'record':settings.separateArtwork?'normal':'big'} options={[{"key":"normal","label":"Обычный"},{"key":"record","label":"Пластинка"},{"key":"big","label":"Большой"}]} onChange={v=>onChange({deck:v,separateArtwork:v==='normal'})}/></>}
{!mobile&&<><SectionTitle>{english?'Player position':'Расположение плеера'}</SectionTitle>
<Segmented<'left'|'right'> value={settings.playerSide??'left'} options={[{key:'left',label:english?'Left':'Слева'},{key:'right',label:english?'Right':'Справа'}]} onChange={playerSide=>onChange({playerSide})}/></>}
{!mobile&&<><SectionTitle>Музыкальные клипы</SectionTitle>
<Toggle label="Автоматический поиск клипов" checked={settings.clipSearch!==false} onChange={clipSearch=>onChange({clipSearch})}/>
<Toggle label="Автовоспроизведение при смене песни" checked={settings.clipAuto!==false} onChange={clipAuto=>onChange({clipAuto})}/>
<ClipSettings track={currentTrack}/></>}
<SectionTitle>Выравнивание заголовка</SectionTitle><Segmented<NonNullable<Settings["titleAlign"]>> value={settings.titleAlign??"center"} options={[{"key":"center","label":"По центру"},{"key":"left","label":"Слева"},{"key":"right","label":"Справа"}]} onChange={v=>onChange({titleAlign:v})}/>
<SectionTitle>Визуализатор</SectionTitle><Segmented<NonNullable<Settings["spectrum"]>> value={settings.spectrum??"bars"} options={[{"key":"bars","label":"Спектр"},{"key":"mirror","label":"Зеркало"},{"key":"dots","label":"Матрица"},{"key":"curve","label":"Контур"},{"key":"off","label":"Выключен"}]} onChange={v=>onChange({spectrum:v})}/>
<SectionTitle>{english ? 'Volume · Wake Slider' : 'Громкость · Wake Slider'}</SectionTitle>
<Toggle label={english?'Show player volume slider':'Показывать ползунок громкости в плеере'} checked={settings.karaokeVolume!==false} onChange={karaokeVolume=>onChange({karaokeVolume,karaokeHideVolume:settings.karaokeHideVolume??(settings.karaokeVolume===false)})}/>
<WakeSettings settings={settings} change={onChange} />
<SectionTitle>{english ? 'Settings sliders' : 'Ползунки настроек'}</SectionTitle>
<Segmented<NonNullable<Settings["rail"]>> value={settings.rail??"thin"} options={[{"key":"thin","label":"Тонкий"},{"key":"pill","label":"Капсула"},{"key":"steps","label":"Деления"}]} onChange={v=>onChange({rail:v})}/>
<SectionTitle>Перемотка</SectionTitle><Segmented<NonNullable<Settings["progressStyle"]>> value={settings.progressStyle??"wave"} options={[{"key":"wave","label":"Волна"},{"key":"line","label":"Линия"},{"key":"dots","label":"Точки"},{"key":"neon","label":"Неон"},{"key":"segments","label":"Штрихи"},{"key":"slim","label":"Тонкий"}]} onChange={v=>onChange({progressStyle:v})}/></div>

        <SectionTitle>{t('settings.glow')}</SectionTitle>
        <Toggle checked={settings.glow} onChange={(glow) => onChange({ glow })} label={t('settings.glow')} />
        {settings.glow&&<div className="mt-4 space-y-3">
          <Segmented<'accent'|'artwork'|'custom'> value={settings.glowSource??'accent'} options={[
            {key:'accent',label:'Акцент'},{key:'artwork',label:'Под обложку'},{key:'custom',label:'Свой цвет'}
          ]} onChange={glowSource=>onChange({glowSource})}/>
          {settings.glowSource==='custom'&&<AccentPicker value={settings.glowColor||settings.accentColor} onChange={glowColor=>onChange({glowColor})}/>}
          <Slider label={t('settings.glowIntensity')} value={settings.glowIntensity} display={`${settings.glowIntensity}%`} min={0} max={100} onChange={(glowIntensity) => onChange({ glowIntensity })} />
        </div>}

        <SectionTitle>{t('settings.snow')}</SectionTitle>
        <Toggle checked={settings.particleEffect==='snow'} onChange={(snow) => onChange({ snow, particleEffect:snow?'snow':'off' })} label={t('settings.snow')} hint={t('settings.snowHint')} />

        <SectionTitle>{t('settings.animations')}</SectionTitle>
        <Segmented<Animations>
          value={settings.animations}
          onChange={(animations) => onChange({ animations })}
          options={[
            { key: 'fade', label: t('settings.anim.fade') },
            { key: 'slide', label: t('settings.anim.slide') },
            { key: 'none', label: t('settings.anim.none') },
          ]}
        />
      </>
    );

    if (appearanceTab === 'karaoke') {
      const mode = (settings.karaokeDeck??'inherit')==='inherit' ? settings.deck??'normal' : settings.karaokeDeck;
      return <div className="deck-settings">

        {!mobile&&<><SectionTitle>Обложка</SectionTitle>
        <div role="radiogroup" aria-label={english?'Cover':'Обложка'} className="flex flex-wrap">
          {(['inherit','normal','record','big'] as const).map((key,i)=>
            <JellyRadio key={key} animate={settings.animations!=='none'} selected={(settings.karaokeDeck??'inherit')===key}
              onSelect={()=>onChange({karaokeDeck:key})}>
              {(english?['Match player','Normal','Record','Large']:['Как в плеере','Обычная','Пластинка','Большая'])[i]}
            </JellyRadio>)}
        </div>
        {mode!=='record'&&<Slider reset={26} label="Скругление" value={settings.karaokeRadius??26} min={0} max={90} display={(settings.karaokeRadius??26)+' px'} onChange={karaokeRadius=>onChange({karaokeRadius})}/>}</>}
        {!mobile&&<><SectionTitle>Видео в караоке</SectionTitle>
        <Toggle label="Показывать клипы" checked={settings.clipKaraoke!==false} onChange={clipKaraoke=>onChange({clipKaraoke})}/>
        <Slider label="Размытие под текстом" reset={40} min={30} max={50} display={(settings.clipBlur??40)+' px'} value={settings.clipBlur??40} onChange={clipBlur=>onChange({clipBlur})}/>
        <Slider label="Затемнение под текстом" reset={44} min={0} max={85} display={(settings.clipDim??44)+'%'} value={settings.clipDim??44} onChange={clipDim=>onChange({clipDim})}/>
        </>}
        <SectionTitle>{settings.language==='en'?'Cover motion':'Движение обложки на фоне'}</SectionTitle>
        <Segmented<NonNullable<Settings['karaokeScene']>> value={settings.karaokeScene??'float'} options={[
          {key:'still',label:settings.language==='en'?'Still':'Статика'},
          {key:'float',label:settings.language==='en'?'Drift':'Плавание'},
          {key:'orbit',label:settings.language==='en'?'Orbit':'Орбита'},
          {key:'pulse',label:settings.language==='en'?'Pulse':'Пульс'}
        ]} onChange={karaokeScene=>onChange({karaokeScene})}/>
        {!mobile&&<><SectionTitle>{english?'Karaoke player position':'Расположение плеера караоке'}</SectionTitle>
        <Segmented<'left'|'right'> value={settings.lyricsSide==='right'?'left':'right'} options={[{key:'left',label:english?'Left':'Слева'},{key:'right',label:english?'Right':'Справа'}]} onChange={side=>onChange({lyricsSide:side==='left'?'right':'left'})}/></>}
        {mobile&&<Toggle label="Зеркальное искажение обложки" checked={settings.karaokeMirror!==false} onChange={karaokeMirror=>onChange({karaokeMirror})}/>}
        <Slider label={english?'Background blur':'Размытие фона'} min={0} max={80} value={settings.karaokeBackgroundBlur??22} display={(settings.karaokeBackgroundBlur??22)+' px'} onChange={karaokeBackgroundBlur=>onChange({karaokeBackgroundBlur})}/>
        <Slider label={english?'Background speed':'Скорость фонового эффекта'} min={0.25} max={3} step={0.25} value={settings.karaokeBackgroundSpeed??1} display={(settings.karaokeBackgroundSpeed??1)+'×'} onChange={karaokeBackgroundSpeed=>onChange({karaokeBackgroundSpeed})}/>
        <SectionTitle>Перемотка</SectionTitle>
        <Toggle label={settings.language==='en'?'Auto-hide controls':'Скрывать кнопки при бездействии'} checked={settings.karaokeHideRails!==false} onChange={karaokeHideRails=>onChange({karaokeHideRails})}/>
        <Toggle label={english?'Hide karaoke volume slider':'Скрывать ползунок громкости в караоке'} checked={settings.karaokeHideVolume??(settings.karaokeVolume===false)} onChange={karaokeHideVolume=>onChange({karaokeHideVolume})}/>
        <Segmented<ProgressStyle> value={settings.karaokeProgress??'line'} options={[
          {key:'line',label:'Обычная'},{key:'dots',label:'Точки'},{key:'slim',label:'Тонкая'},{key:'segments',label:'Деления'},{key:'wave',label:'Волна'},{key:'neon',label:'Неон'}
        ]} onChange={karaokeProgress=>onChange({karaokeProgress})}/>
        <SectionTitle>Визуализатор</SectionTitle>
        <Segmented<NonNullable<Settings['karaokeSpectrum']>> value={settings.karaokeSpectrum??'bars'} options={[
          {key:'bars',label:'Столбики'},{key:'mirror',label:'Зеркало'},{key:'dots',label:'Точки'},{key:'curve',label:'Кривая'},{key:'off',label:'Выкл.'}
        ]} onChange={karaokeSpectrum=>onChange({karaokeSpectrum})}/>
        <SectionTitle>Текст песни</SectionTitle>
        <Slider label={settings.language==='en'?'Lyrics delay (+ later)':'Задержка текста (+ позже)'} reset={0} min={-100} max={100} value={Math.round((settings.karaokeDelay??0)*10)} display={((settings.karaokeDelay??0)>0?'+':'')+(settings.karaokeDelay??0).toFixed(1)+(settings.language==='en'?' s':' с')} onChange={v=>onChange({karaokeDelay:v/10})}/>
        <Slider label="Размытие соседних строк" min={0} max={8} value={settings.karaokeBlur??4} display={(settings.karaokeBlur??4)+' px'} onChange={karaokeBlur=>onChange({karaokeBlur})}/>
        <Toggle label="Плавная смена строк" checked={settings.karaokeMotion!==false} onChange={karaokeMotion=>onChange({karaokeMotion})}/>
      </div>
    }
    if (appearanceTab === 'mini') {
      const modes=settings.miniModes??(mobile?settings.miniProgress?['line','fill'] as const:['line'] as const:['fill'] as const);
      const active:readonly string[]=modes;
      const art=data.recentTracks?.[0]?.artwork||data.tracks[0]?.artwork;
      const sample=(kind:string)=><span className="dock-sample" data-kind={kind}>
        <i style={art?{backgroundImage:'url("'+art+'")'}:undefined}/><b/><em/><em/></span>;
      return <>
        {mobile&&<MiniStudio s={settings} change={onChange} track={currentTrack??data.recentTracks?.[0]??data.tracks[0]}/>}
        <SectionTitle>Стиль</SectionTitle>
        <RubberSegment className="dock-choices styles">
          {(['classic','capsule','island','vinyl'] as const).map((layout,i)=>
            <button key={layout} onClick={()=>onChange({miniLayout:layout,miniRadius:[14,68,24,36][i],miniRound:i===1||i===3,miniWidth:i===0?100:94})}
              aria-pressed={(settings.miniLayout==='studio'?'classic':settings.miniLayout??'classic')===layout}>
              {sample(layout)}{['Полный','Закруглённый','Гибрид','Винил'][i]}
            </button>)}
        </RubberSegment>
        <SectionTitle>Фон</SectionTitle>
        <RubberSegment className="dock-choices">{(['theme','blur','color','empty'] as const).map((fill,i)=>
          <button key={fill} onClick={()=>onChange({miniFill:fill})} aria-pressed={(settings.miniFill??'theme')===fill}>
            {sample(fill)}{['Тема','Обложка','Цвет обложки','Без фона'][i]}</button>)}</RubberSegment>
        <SectionTitle>Прогресс</SectionTitle>
        <Hint>Можно выбрать несколько вариантов.</Hint>
        <RubberSegment className="dock-choices">{(['line','fill','ring'] as const).map((mode,i)=>
          <button key={mode} aria-pressed={active.includes(mode)} onClick={()=>{
            const next=active.includes(mode)?modes.filter(v=>v!==mode):[...modes,mode];
            if(next.length)onChange({miniModes:next});
          }}>{sample(mode)}{['Линия','Фоном','Вокруг обложки'][i]}</button>)}</RubberSegment>
        <SectionTitle>Форма и размер</SectionTitle>
        <Toggle label="Круглая обложка" checked={!!settings.miniRound} onChange={miniRound=>onChange({miniRound})}/>
        <div className="mt-4 space-y-3">
          <Slider reset={settings.miniLayout==="classic"?100:94} label="Ширина" min={mobile?82:45} max={100} value={settings.miniWidth??(!settings.miniLayout||settings.miniLayout==='classic'||settings.miniLayout==='studio'?100:94)} display={(settings.miniWidth??(!settings.miniLayout||settings.miniLayout==='classic'||settings.miniLayout==='studio'?100:94))+'%'} onChange={miniWidth=>onChange({miniWidth})}/>
          <Hint>Минимальная ширина зависит от числа включённых кнопок.</Hint>
          <Slider reset={96} label="Высота" value={mobile?Math.min(settings.miniHeight??68,82):settings.miniHeight??96} min={mobile?58:80} max={mobile?82:136} display={(mobile?Math.min(settings.miniHeight??68,82):settings.miniHeight??96)+' px'} onChange={miniHeight=>onChange({miniHeight})}/>
          <Slider reset={settings.miniLayout==="classic"?0:36} label="Радиус" value={settings.miniRadius??(mobile?(settings.miniLayout==='classic'?15:24):!settings.miniLayout||settings.miniLayout==='classic'?0:36)} min={0} max={68} display={(settings.miniRadius??(mobile?(settings.miniLayout==='classic'?15:24):!settings.miniLayout||settings.miniLayout==='classic'?0:36))+' px'} onChange={miniRadius=>onChange({miniRadius})}/>
          <Slider reset={86} label="Непрозрачность" value={settings.miniOpacity??86} min={20} max={100} display={(settings.miniOpacity??86)+'%'} onChange={miniOpacity=>onChange({miniOpacity})}/>
          <Toggle label="Матовое стекло" checked={settings.miniBlur!==false} onChange={miniBlur=>onChange({miniBlur})}/>
        </div>
        <div className="mini-options">
          <div className="mini-options-heading">
            <SectionTitle>Кнопки мини-плеера</SectionTitle>
            <button type="button" onClick={()=>onChange({miniButtons:mobile?{like:true,next:true,dislike:true,queue:true}:{}})}>Показать все</button>
          </div>
          <div className="mini-options-grid">
            {(Object.keys(miniButtons) as MiniButton[]).filter(id=>!mobile||['like','next','dislike','queue'].includes(id)).map(id=>{
              const Icon=buttonIcons[id],enabled=settings.miniButtons?.[id]??(!mobile||id==='like'||id==='next');
              return <button type="button" key={id} role="switch" aria-checked={enabled}
                onClick={()=>onChange({miniButtons:{...settings.miniButtons,[id]:!enabled}})}>
                <Icon size={16}/><span>{miniButtons[id]}</span><SquishSwitch checked={enabled} animate={animate}/>
              </button>
            })}
          </div>
        </div>
        {mobile&&<>
          <Toggle label="Меню трека" checked={settings.miniMore!==false} onChange={miniMore=>onChange({miniMore})}/>
          <SectionTitle>Информация о треке</SectionTitle>
          <Toggle label="Имя исполнителя" checked={settings.phoneShowArtist!==false} onChange={phoneShowArtist=>onChange({phoneShowArtist})}/>
          {settings.phoneShowArtist!==false&&<Toggle label="Аватар исполнителя" checked={settings.miniAvatar!==false} onChange={miniAvatar=>onChange({miniAvatar})}/>}
          <Toggle label="Время воспроизведения" checked={!!settings.miniTime} onChange={miniTime=>onChange({miniTime})}/>
          <SectionTitle>Поведение</SectionTitle>
          <Toggle label="Сворачивать при прокрутке" checked={settings.miniCollapse!==false} onChange={miniCollapse=>onChange({miniCollapse})}/>
          <Toggle label="Свайпы для смены трека и открытия плеера" checked={settings.miniSwipe??settings.phoneSwipe??true} onChange={miniSwipe=>onChange({miniSwipe})}/>
          <button type="button" className="ph-item" onClick={()=>onChange({
            miniWidth:100,miniHeight:68,miniRadius:15,miniOpacity:86,miniBlur:true,miniLayout:'classic',miniRound:false,miniCoverSize:52,
            miniAvatar:true,phoneShowArtist:true,miniTime:false,miniMore:true,miniButtons:{},miniCollapse:true,miniSwipe:true,
            miniProgress:false,miniModes:mobile?['line']:['fill'],miniFill:'theme'
          })}>Сбросить настройки мини-плеера</button>
        </>}
      </>;
    }
    return (
      <>
        <SectionTitle>{t('settings.background')}</SectionTitle>
        <Segmented<BackgroundStyle>
          value={settings.background}
          onChange={(background) => onChange({ background })}
          options={[
            { key: 'classic', label: t('settings.bg.classic') },
            ...(mobile?[]:[{key:'oled' as const,label:t('settings.bg.oled')}]),
            { key: 'dynamic', label: t('settings.bg.dynamic') },
            { key: 'image', label: t('settings.bg.image') },
          ]}
        />
<SectionTitle>Изображение и эффекты</SectionTitle><RubberSegment actions className="wall-actions"><button onClick={()=>void pick("background")}><ImageIcon size={16}/>{settings.backgroundImage?"Заменить фото":"Выбрать фото"}</button>{settings.backgroundImage&&<><button onClick={()=>onChange({backgroundBlur:12,backgroundDim:45,backgroundBrightness:100,backgroundSaturation:100,backgroundZoom:100,backgroundPosition:50})}>Сбросить эффекты</button><button onClick={()=>onChange({backgroundImage:"",background:"classic"})}>Убрать фото</button></>}</RubberSegment>
{settings.background==="image"&&settings.backgroundImage?<div className="wall-tools"><Slider label="Размытие" min={0} max={48} value={settings.backgroundBlur??12} display={(settings.backgroundBlur??12)+" px"} onChange={backgroundBlur=>onChange({backgroundBlur})}/>
<Slider label="Затемнение" min={0} max={95} value={settings.backgroundDim??45} display={(settings.backgroundDim??45)+" %"} onChange={backgroundDim=>onChange({backgroundDim})}/>
<Slider label="Насыщенность" min={0} max={200} value={settings.backgroundSaturation??100} display={(settings.backgroundSaturation??100)+" %"} onChange={backgroundSaturation=>onChange({backgroundSaturation})}/>
<Slider label="Яркость" min={30} max={170} value={settings.backgroundBrightness??100} display={(settings.backgroundBrightness??100)+" %"} onChange={backgroundBrightness=>onChange({backgroundBrightness})}/>
<Slider label="Масштаб" min={100} max={160} value={settings.backgroundZoom??100} display={(settings.backgroundZoom??100)+" %"} onChange={backgroundZoom=>onChange({backgroundZoom})}/>
<Slider label="Положение по высоте" min={0} max={100} value={settings.backgroundPosition??50} display={(settings.backgroundPosition??50)+" %"} onChange={backgroundPosition=>onChange({backgroundPosition})}/></div>:<Hint>Выберите фотографию, чтобы настроить размытие, цвет и масштаб. PNG, JPG, WEBP или GIF до 6 МБ.</Hint>}
      </>
    );
  };

  const content = (category:Category) => {
    if(mobile){
      if(category==='audio')return <AudioPanel s={settings} update={onChange} tone={()=>openCategory('tone')}/>
      if(category==='interface')return <>
        <Toggle label="Свайпы в плеере" checked={settings.phoneSwipe!==false} onChange={phoneSwipe=>onChange({phoneSwipe})}/>
        <Toggle label="Свайпы в мини-плеере" checked={settings.miniSwipe!==false} onChange={miniSwipe=>onChange({miniSwipe})}/>
        <Toggle label="Сворачивать при прокрутке" checked={settings.miniCollapse!==false} onChange={miniCollapse=>onChange({miniCollapse})}/></>;
      if(category==='appearance')return <>
        <PhoneTheme settings={settings} onChange={onChange}/>
        <Toggle label="Анимации" checked={settings.animations!=='none'} onChange={v=>onChange({animations:v?'fade':'none'})}/>
        <Toggle label="Значки площадок" checked={settings.showPlatforms!==false} onChange={showPlatforms=>onChange({showPlatforms})}/>
        <details className="ph-group"><summary>Шрифты и интерфейс</summary>{appearanceContent('interface')}</details>
        <details className="ph-group"><summary>Фоновое изображение</summary>{appearanceContent('wallpaper')}</details>
        <details className="ph-group"><summary>Поиск</summary><Studio tab="find" data={data} change={onChange}/></details>
        <details className="ph-group"><summary>Моя волна</summary><Studio tab="orb" data={data} change={onChange}/></details>
      </>;
      if(category==='general'){
        const sources=['youtube','soundcloud','spotify','itunes','yandex'] as const
        const hidden=settings.hiddenSources??[]
        const enabled=sources.filter(id=>!hidden.includes(id))
        return <>
          <SectionTitle>Нижняя панель</SectionTitle>
          <Slider label="Прозрачность" min={0} max={100} reset={31} value={settings.navTransparency??31} display={(settings.navTransparency??31)+'%'} onChange={navTransparency=>onChange({navTransparency})}/>
          <SectionTitle>Платформа</SectionTitle>
          <Toggle label="Авто" hint="Из всех площадок" checked={enabled.length===sources.length} onChange={v=>onChange({hiddenSources:v?[]:sources.slice(1)})}/>
          <div className="source-picks">{sources.map(id=><button key={id} aria-label={id} aria-pressed={enabled.includes(id)} disabled={enabled.length===1&&enabled.includes(id)} onClick={()=>onChange({hiddenSources:hidden.includes(id)?hidden.filter(x=>x!==id):[...hidden,id]})}><PlatformIcon source={id} size={29}/></button>)}</div>
          <SectionTitle>Медиатека</SectionTitle>
          <Hint>Куда добавлять треки</Hint>
          <div className="insert-picks">{(['start','end'] as const).map(key=><button key={key} aria-pressed={settings.playlistInsert===key} onClick={()=>onChange({playlistInsert:key})}><i/><i/><i/>{key==='start'?'В начало':'В конец'}{key===settings.playlistInsert?'　✓':''}</button>)}</div>
          <SectionTitle>Очередь</SectionTitle>
          <Toggle label="Продолжать очередь" hint="После последнего трека запустить похожие" checked={!!settings.phoneRadio} onChange={phoneRadio=>onChange({phoneRadio})}/>
          <Toggle label="Добавлять следующие" hint="Включать весь список после выбранной песни" checked={settings.phoneList!==false} onChange={phoneList=>onChange({phoneList})}/>
          <Toggle label="Автопереход к следующему треку" checked={settings.autoplay} onChange={autoplay=>onChange({autoplay})}/>
          <SectionTitle>При запуске</SectionTitle>
          <Segmented<'home'|'library'|'track'> value={settings.phoneStart??'home'} onChange={phoneStart=>onChange({phoneStart})} options={[{key:'home',label:'Главная'},{key:'library',label:'Медиатека'},{key:'track',label:'Трек'}]}/>
          <SectionTitle>{t('settings.language')}</SectionTitle>
          <Segmented<import('../types').Language> value={settings.language} onChange={language=>onChange({language})} options={[{key:'ru',label:'Русский'},{key:'en',label:'English'}]}/>
        </>
      }
    }
    switch (category) {
      case 'stats':return <StatisticsView embedded data={data} onPlayList={onPlayList}/>;
      case 'interface':return appearanceContent('interface');
      case 'taste': {
        const {shades}=tasteClusters(data);
        const levels=[0,.4,1,2];
        const labels=english?['Mute','Less','Normal','More']:['Выкл.','Реже','Обычно','Чаще'];
        return <div className="taste-console">
          <header><small>LOTUS / MIX　·　{String(shades.length).padStart(2,'0')} CH</small>
            <h2>{english?'Taste mixer':'Оттенки вкуса'}</h2>
            <p>{!shades.length?(english?'Play and like tracks to build your mix.':'Слушайте музыку и ставьте лайки, чтобы собрать свой микс.'):
            english?'Percentages reflect your listening history and likes. Adjust each channel for My Wave.':'Проценты показывают долю в истории и лайках. Настройте, как часто слышать каждое направление в «Моей волне».'}</p>
          </header>
          <div className="taste-channels">{shades.map(({id,items,label,percent},i)=>{
            const level=settings.shadeLevels?.[id]??1;
            return <section key={id} data-muted={!level}>
              <div className="taste-art">
                <TrackCover src={items[0]?.artwork} title={items[0]?.title||label} artist={items[0]?.artist||''} className="h-full w-full"/>
                <small>CH / {String(i+1).padStart(2,'0')}</small><b>{percent}%</b>
              </div>
              <h3>{label}</h3>
              <p>{[...new Set(items.map(t=>t.artist))].slice(0,3).join(' · ')}</p>
              <div className="taste-fader" role="group" aria-label={label}>
                <span><i style={{height:(levels.indexOf(level)+1)*25+'%'}}/></span>
                {labels.map((text,j)=><button key={text} aria-pressed={level===levels[j]}
                  onClick={()=>onChange({shadeLevels:{...settings.shadeLevels,[id]:levels[j]}})}>{text}</button>)}
              </div>
            </section>
          })}</div>
          {(!!Object.keys(settings.tasteBoosts).length||!!Object.keys(settings.shadeLevels||{}).length)&&
            <button className="mt-4 rounded-lg border border-white/20 px-4 py-2 text-xs" onClick={()=>onChange({shadeLevels:{},tasteBoosts:{}})}>{english?'Reset mix and artist preferences':'Сбросить микс и предпочтения артистов'}</button>}
        </div>;
      }

      case 'discord':return <DiscordSettings settings={settings} onChange={onChange}/>
      case 'overlay':return !mobile&&<OverlaySettings settings={settings} onChange={onChange} track={currentTrack??data.tracks[0]}/>
      case 'hotkeys':return !mobile&&<Hotkeys settings={settings} onChange={onChange}/>
      case 'general':
        return (
          <>
            <SectionTitle>{t('settings.language')}</SectionTitle>
            <Segmented<import('../types').Language>
              value={settings.language}
              onChange={(language) => onChange({ language })}
              options={[
                { key: 'ru', label: t('settings.russian') },
                { key: 'en', label: t('settings.english') },
              ]}
            />

            <SectionTitle>{english?"Library":"Медиатека"}</SectionTitle>
            <Hint>{english?"Where to insert new playlist tracks.":"Куда ставить трек, добавленный в плейлист."}</Hint>
            <Segmented<PlaylistInsert>
              value={settings.playlistInsert}
              onChange={(playlistInsert) => onChange({ playlistInsert })}
              options={[
                { key: 'start', label: (english?"At the beginning":"В начало") },
                { key: 'end', label: (english?"At the end":"В конец") },
              ]}
            />

            {mobile ? null : <>
            <SectionTitle>{english?"Startup and window behavior":"Запуск и поведение окна"}</SectionTitle>
            <div className="space-y-2">
              <Toggle
                checked={settings.autoStart}
                onChange={(autoStart) => onChange({ autoStart })}
                label={english?"Launch at startup":"Автозапуск"}
                hint={english?"Open Lotus when you sign in":"Lotus открывается сам, когда включается компьютер"}
              />
              <Toggle
                checked={settings.minimizeToTray}
                onChange={(minimizeToTray) => onChange({ minimizeToTray })}
                label={english?"Minimize to tray":"Сворачивать в трей"}
                hint={english?"Closing the window keeps music playing. Use the tray menu to quit.":"Крестик прячет окно в системный трей, музыка играет дальше. Выход — через меню трея"}
              />
            </div>
            </>}
            <div className="mt-4">
              <p className="mb-2 text-[13px] font-bold text-white">{english?"Resource saving":"Экономия ресурсов"}</p>
              <Hint>{english?"When to disable demanding animations and snow.":"Когда отключать тяжёлые анимации и снег."}</Hint>
              <Segmented<ResourceSaving>
                value={settings.resourceSaving}
                onChange={(resourceSaving) => onChange({ resourceSaving })}
                options={[
                  { key: 'off', label: (english?"Off":"Выключено") },
                  { key: 'minimized', label: (english?"When minimized":"При сворачивании") },
                  { key: 'background', label: (english?"In the background":"В фоне") },
                ]}
              />
            </div>
          </>
        );

      case 'tone': return <TonePanel settings={settings} onChange={onChange}/>;
      case 'audio':
        return (
          <>
            {mobile?<PhoneSources s={settings} update={onChange}/>:<>

            <SectionTitle>{t('settings.audioOutput')}</SectionTitle>
            <div className="space-y-1">
              <Row icon={<VolumeIcon size={17} />} label={t('settings.audioDefault')} active={settings.audioDeviceId === ''} onClick={() => onChange({ audioDeviceId: '' })} />
              {devices.map((device, index) => (
                <Row
                  key={device.deviceId || index}
                  icon={<VolumeIcon size={17} />}
                  label={device.label || t('settings.device', { n: index + 1 })}
                  active={settings.audioDeviceId === device.deviceId}
                  onClick={() => onChange({ audioDeviceId: device.deviceId })}
                />
              ))}
              {devices.length === 0 && <p className="px-3 text-[11px] text-dim">{t('settings.noDevices')}</p>}
            </div>

            </>}
            <SectionTitle>{t('settings.audioQuality')}</SectionTitle>
            {mobile&&<Hint>Плеер выберет ближайшее доступное качество. Битрейт зависит от источника.</Hint>}
            <div className="space-y-1">
              {([
                { key: 'low', label: t('settings.quality.low'), kbps: 128 },
                { key: 'medium', label: t('settings.quality.medium'), kbps: 256 },
                { key: 'high', label: t('settings.quality.high'), kbps: 320 },
              ] as Array<{ key: AudioQuality; label: string; kbps: number }>).map((quality) => (
                <Row
                  key={quality.key}
                  icon={<VolumeIcon size={17} />}
                  label={quality.label}
                  active={settings.audioQuality === quality.key}
                  onClick={() => onChange({ audioQuality: quality.key })}
                  right={mobile?undefined:<span className="font-pixel text-[9px] text-dim">{quality.kbps} kbps</span>}
                />
              ))}
            </div>

            <SectionTitle>{t('settings.volumeTransitions')}</SectionTitle>
            <div className="space-y-2">
              <Toggle checked={settings.normalizeVolume} onChange={(normalizeVolume) => onChange({ normalizeVolume })} label={t('settings.normalize')} hint={t('settings.normalizeHint')} />
              {!mobile&&typeof window!=='undefined'&&'__TAURI_INTERNALS__' in window&&
                <Toggle checked={settings.quickStart!==false} onChange={(quickStart)=>onChange({quickStart})}
                  label={settings.language==='en'?'Quick start':'Быстрый старт'}
                  hint={settings.language==='en'?'Preloads one track on hover or the top search result. Uses extra data.':'Заранее загружает первый результат поиска или трек под курсором. Расходует дополнительный трафик.'} />}
              <Toggle checked={mobile?settings.quickStart!==false:settings.gapless} onChange={(gapless) => onChange(mobile?{gapless,quickStart:gapless}:{gapless})} label={mobile?'Подготовить следующий трек':t('settings.gapless')} hint={mobile?'Подготовить второй аудиоканал, чтобы сократить паузу в очереди':t('settings.gaplessHint')} />
              <Toggle checked={settings.crossfade} onChange={(crossfade) => onChange({ crossfade })} label={t('settings.crossfade')} hint={t('settings.crossfadeHint')} />
            </div>

          </>
        );

      case 'proxy': return <ProxyPanel route={settings.proxy} onApply={proxy=>onChange({proxy})}/>;
      case 'storage':
        return <StoragePanel info={storageInfo} animate={animate} en={english}
          clear={onClearCache} refresh={onRefreshStorage} choose={onChooseCacheFolder}/>;

      case 'cover':case 'orb':case 'find':return <Studio tab={category} data={data} change={onChange}/>;
      case 'player': return mobile?<PlayerStudio settings={settings} change={onChange} track={currentTrack??data.recentTracks?.[0]??data.tracks[0]}/>:appearanceContent('player');
      case 'appearance':return <><PhoneTheme settings={settings} onChange={onChange}/>{!mobile&&appearanceContent(category)}</>;
      case 'mini':
      case 'karaoke': case 'wallpaper': return appearanceContent(category);
      case 'about':
        return (
          <>
            {!mobile&&!apkBuild&&window.api.discordRpc?<AboutCard version={APP_VERSION} open={()=>openCategory('discord')}/>:<>
            <SectionTitle>Версия и файлы</SectionTitle><div className="flex flex-col items-center py-4">
              <span className="flex h-20 w-20 items-center justify-center rounded-3xl bg-lime text-ink shadow-glow"><LotusIcon size={46} /></span>
              <p className="mt-4 text-xl font-extrabold text-white">Lotus</p>
              <p className="mt-1 text-[11px] text-dim">Lotus · музыка без границ</p>
            </div>
            <div className="space-y-1">
              <Row icon={<InfoIcon size={17} />} label={t('settings.aboutVersion')} detail={t('settings.aboutActual')} right={<span className="font-pixel text-[10px] text-dim">{apkBuild ? APK_VERSION : APP_VERSION}</span>} />
              <Row icon={<LibraryIcon size={17} />} label={t('settings.dataFolder')} onClick={() => void window.api.openAppFolder('userData')} right={<span className="text-dim"><ChevronRight size={16} className="inline-block align-middle shrink-0"/></span>} />
              <Row icon={<ClockIcon size={17} />} label="app-debug.log" onClick={() => void window.api.openAppFolder('logs')} right={<span className="text-dim"><ChevronRight size={16} className="inline-block align-middle shrink-0"/></span>} />
            </div>
            </>}
            <SectionTitle>Сброс настроек</SectionTitle><div className="mt-5 rounded-2xl border border-white/[0.06] bg-panel2/50 p-4">
              {confirmReset ? (
                <div className="flex items-center gap-3">
                  <span className="flex-1 text-[12px] font-bold text-white">{t('settings.resetConfirm')}</span>
                  <button onClick={() => { onReset(); setConfirmReset(false); }} className="rounded-xl bg-red-500/90 px-4 py-2 text-[11px] font-extrabold text-white">{t('settings.resetYes')}</button>
                  <button onClick={() => setConfirmReset(false)} className="rounded-xl border border-white/10 px-4 py-2 text-[11px] font-bold text-dim">{t('common.cancel')}</button>
                </div>
              ) : (
                <button onClick={() => setConfirmReset(true)} className="flex items-center gap-2 text-[12px] font-bold text-dim transition hover:text-red-400">
                  <TrashIcon size={15} /> {t('settings.reset')}
                </button>
              )}
            </div>
          </>
        );
    }
  };

  const input = useRef<HTMLInputElement>(null);
  const Surface = bits ? SpotlightCard : 'div';
  return (
    <ConsoleMode.Provider value={!bits?'off':animate?'spring':'still'}>
    <Surface {...(bits?{disabled:!animate,intensity:animate ? .10 : 0, borderGlow:0, spotlightColor:'rgb(var(--c-accent))',flare:false}: {})}
      className="settings-grid" data-section={mobile&&detail}
      onKeyDown={event=>{
        if (!bits || event.defaultPrevented) return;
        if ((event.ctrlKey||event.metaKey) && event.code==='KeyK') {
          event.preventDefault();
          input.current?.focus();
          input.current?.select();
        }
        if (!['ArrowDown','ArrowUp'].includes(event.key)) return;
        const target = event.target as HTMLElement;
        if (target!==input.current && !target.matches('.settings-item')) return;
        const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('nav .settings-item'));
        const pos = rows.findIndex(row=>row===target);
        event.preventDefault();
        const next = pos<0 ? event.key==='ArrowDown'?0:rows.length-1 : pos+(event.key==='ArrowDown'?1:-1);
        (rows[next]??input.current)?.focus();
      }}>
      {searching&&!index&&<div hidden ref={indexRoot}>{groups.flatMap(g=>g.items).map(({key})=>
        <div key={key} data-tab={key}>{content(key)}</div>)}</div>}
      <nav className="overflow-y-auto py-4 pl-3 pr-2">
        
        <div className="settings-person mb-3 flex items-center rounded-2xl bg-panel p-2">
          <button onClick={()=>showProfile?.()} className="flex min-w-0 flex-1 items-center gap-2 text-left">
            <Avatar profile={data.profile} size={mobile?62:40}/>
            <span className="min-w-0 text-xs"><b className="block truncate">{data.profile.nickname}</b>
              <span className="block truncate text-dim">@{data.profile.username || data.profile.nickname}</span>
              <ProfileBadge role={data.profile.role} withLabel className="mt-1 !text-[8px]" />
            </span>
          </button>
          {bits?<GhostButton aria-label={english?"Close":"Закрыть"} onClick={onClose}><CloseIcon size={18}/></GhostButton>:<button aria-label={english?"Profile":"Профиль"} className="rounded-full p-1 text-dim hover:text-white" onClick={showProfile}><MiniIcons.EditIcon size={19} /></button>}
        </div>
            {mobile&&<button className="phone-progress" onClick={()=>openCategory('stats')}><NavChartBar size={24}/><b>{data.tracks.length} {english?'in library':'в медиатеке'}</b><span>{Math.floor(data.stats.secondsListened/60)} {english?'min':'мин'}</span></button>}
            <input ref={input} type="search"  className="lotus-find" placeholder={english?"Search settings":"Поиск настроек"} aria-label={english?"Search settings":"Поиск настроек"} value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&results.length){openCategory(results[0].items[0].key,results[0].items[0].hit)}if(e.key==='Escape'&&query){e.preventDefault();e.stopPropagation();setQuery('')}}}/>
            {!results.length&&<p className="p-3 text-xs text-dim">{english?"No results":"Ничего не найдено"}</p>}
            {results.map((group) => (
              <div key={group.title} className="mb-3 last:mb-0">
                <p className="px-3 pb-1.5 pt-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-dim">{group.title}</p>
                <div className="overflow-hidden rounded-2xl bg-panel">
                  {group.items.map((item) => (
                    <button
                      key={item.key+item.hit} aria-current={!mobile&&category===item.key?"page":undefined}
                      onClick={()=>{openCategory(item.key,item.hit)}}
                      className={cn(
                        'flex w-full items-center gap-3 settings-item px-3 py-2.5 text-left text-[12px] font-bold transition',
                        category === item.key ? 'bg-white/[0.08] text-white' : 'text-dim hover:bg-white/[0.04] hover:text-white',
                      )}
                    >
                      <span className={cn(category === item.key && 'text-accent')}>{item.icon}</span>
                      {item.hit?<span className="dt-hit"><small>{item.label}</small>{item.hit}</span>:item.label}{mobile&&<MiniIcons.ChevronLeftIcon size={16} className="ml-auto shrink-0 rotate-180 opacity-60"/>}
                      {!mobile&&category === item.key && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-lime" />}
                    </button>
                  ))}

                </div>
              </div>
            ))}
      </nav>
      {(!mobile||detail)&&<section key={category} data-panel={category} className="settings-work anim-fade min-w-0 overflow-y-auto p-5">
        {mobile&&detail&&<button className="studio-back" data-studio-back onClick={()=>details(false)}><MiniIcons.ArrowIcon className="inline rotate-180" size={15}/> {english?"Settings":"Настройки"}</button>}<h1 className="mb-4 text-2xl font-extrabold tracking-tight">{groups.flatMap(group => group.items).find(item => item.key === category)?.label}</h1>
        <div className={mobile ? "rounded-2xl bg-panel p-4" : "settings-body"}>
            {uploadError && <p className="mb-3 text-[11px] text-red-400">{uploadError}</p>}

            {!mobile&&(bits?["wallpaper","player","karaoke"]:["wallpaper","player","karaoke","mini"]).includes(category)&&<DesktopMotion.Provider value={null}><DeskPreview data={data} tab={category}/></DesktopMotion.Provider>}
            {bits && category==='mini' && <DesktopMotion.Provider value={null}><Bench settings={settings} track={currentTrack??data.recentTracks?.[0]??data.tracks[0]} tab={category} animate={animate}
              buttons={(Object.keys(miniButtons) as MiniButton[]).filter(key=>settings.miniButtons?.[key]!==false).map(key=>{
                const Icon = buttonIcons[key];
                return <button key={key} aria-label={(english?'Hide · ':'Скрыть · ')+miniButtons[key]} onClick={()=>onChange({miniButtons:{...settings.miniButtons,[key]:false}})}><Icon size={16}/></button>;
              })}/></DesktopMotion.Provider>}
            {!mobile && (['discord','stats','storage','overlay','hotkeys','appearance'].includes(category)) ? content(category) : <SettingsBlocks>{content(category)}</SettingsBlocks>}
            <div className="settings-foot mt-7 flex items-center gap-2 border-t border-white/[0.06] pt-4 text-[10px] text-dim">
              <CheckIcon size={13} className="text-accent" /> {t('settings.dataHint')}
            </div>
          </div>
      </section>}
    </Surface>
    </ConsoleMode.Provider>
  );
}

function StoragePanel({info, animate, en, clear, refresh, choose}: {
  info: StorageInfo; animate: boolean; en: boolean;
  clear: () => void | Promise<void>; refresh: () => void; choose: () => void;
}) {
  const [details, setDetails] = useState(false);
  const [confirm, ask] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, report] = useState('');
  const disk = info.disk;
  const rows = [
    [en?'Track cache':'Кэш треков', info.cache, MiniIcons.DownloadIcon],
    [en?'Downloads':'Скачанные треки', info.downloads, LibraryIcon],
    [en?'Artwork':'Обложки', info.artwork, ImageIcon],
    [en?'Other data':'Прочие данные', info.other, SettingsIcon]
  ] as const;
  const clean = async () => {
    if (busy) return;
    ask(false);
    setBusy(true);
    report(en?'Clearing…':'Очистка…');
    try {
      await clear();
      report(en?'Audio cache cleared':'Аудиокэш очищен');
    } catch (error) { report(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  };
  return <div className="storage-view">
    <section className="storage-summary">
      <div><small>{en?'Used by Lotus':'Данные Lotus'}</small><strong>{formatBytes(info.total)}</strong></div>
      {disk && <div><small>{en?'Free on disk':'Свободно на диске'}</small><strong>{formatBytes(disk.available)}</strong>
        <small>{en?'of ':'из '}{formatBytes(disk.capacity)}</small></div>}
      <button onClick={()=>{report(''); refresh()}} aria-label={en?'Refresh':'Обновить'}><RefreshIcon size={18}/></button>
    </section>
    <section className="storage-panel">
      <header><h3>{en?'App data':'Состав данных'}</h3>
        <StorageSwitch width={42} height={24} still={!animate} label={en?'File counts':'Число файлов'}
          trackColor="rgb(var(--c-white)/.2)" thumbColor="rgb(var(--c-white))" thumbOnColor="rgb(var(--c-page))"
          trackOnColor="rgb(var(--c-accent))" checked={details} onChange={setDetails}/>
      </header>
      {rows.map(([label,entry,Icon]) => <div key={label} className="storage-line">
        <Icon size={17}/><span>{label}</span>{details && <small>{en?'Files':'Файлов'} · {entry.files}</small>}<b>{formatBytes(entry.bytes)}</b>
      </div>)}
    </section>
    <section className="storage-panel">
      <h3>{en?'Audio cache':'Аудиокэш'}</h3>
      <p>{en?'Clearing removes offline copies. Downloads and playlists stay intact.':'После очистки кэшированные треки придётся загрузить заново. Скачанные файлы и плейлисты сохранятся.'}</p>
      <div className="storage-actions">
        {confirm ? <>
          <button onClick={()=>void clean()}>{en?'Clear':'Очистить'} · {formatBytes(info.cache.bytes)}</button>
          <button onClick={()=>ask(false)}>{en?'Cancel':'Отмена'}</button>
        </> : animate ? <HoldButton size="sm" radius={12} holdTime={1100} glow={false}
          disabled={busy || !info.cache.files} onTap={()=>ask(true)} onHold={()=>void clean()}
          backgroundColor="rgb(var(--c-white)/.09)" textColor="rgb(var(--c-white))" fillColor="#ab374d"
          icon={<TrashIcon size={15}/>} doneLabel={en?'Clearing…':'Очистка…'}>
          {en?'Clear cache':'Очистить кэш'}
        </HoldButton> : <button disabled={busy || !info.cache.files} onClick={()=>ask(true)}>{en?'Clear cache':'Очистить кэш'}</button>}
        <button onClick={()=>void window.api.openAppFolder('cache').catch(error=>report(String(error)))}><LibraryIcon size={16}/>{en?'Open folder':'Открыть папку'}</button>
        {!('__TAURI_INTERNALS__' in window) && <button onClick={choose}>{en?'Change folder':'Сменить папку'}</button>}
      </div>
      <output role="status">{status}</output>
      <small className="block break-all">{info.cacheDir}</small>
    </section>
  </div>;
}
