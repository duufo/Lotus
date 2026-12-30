export type Source = 'soundcloud' | 'youtube' | 'spotify' | 'yandex' | 'itunes' | 'local';
export type SourceFilter = 'all' | 'soundcloud' | 'youtube' | 'spotify' | 'yandex' | 'itunes';
export type View = 'home' | 'stats' | 'library' | 'search' | 'import' | 'profile' | 'settings' | 'player';
export type Theme = 'dark' | 'light' | 'system';
export type Language = 'ru' | 'en';
export type SourcePriority = 'soundcloud' | 'youtube';
export type BackgroundStyle = 'classic' | 'oled' | 'dynamic' | 'image';
export type Animations = 'fade' | 'slide' | 'none';
export type AudioQuality = 'low' | 'medium' | 'high';
export type ColorPreset = 'track' | 'neutral' | 'amoled' | 'crimson' | 'lime' | 'custom';
export type FontFamily = 'Verdana' | 'Tahoma' | 'Trebuchet MS' | 'Georgia' | 'Cambria' | 'Consolas' | 'Courier New' | 'Calibri' | 'Impact' | 'google' | 'inter' | 'roboto' | 'mono' | 'serif' | 'arial' | 'segoe' | 'custom';
export type FontWeight = 'auto' | '400' | '500' | '600' | '700';
export type CornerRadius = 'none' | 'small' | 'medium' | 'large';
export type ProgressStyle = 'wave' | 'line' | 'dots' | 'segments' | 'slim' | 'neon';
export type PlaylistInsert = 'start' | 'end';
export type ResourceSaving = 'off' | 'minimized' | 'background';
export type CoverSize = 'compact' | 'standard' | 'large';
export type ParticleEffect = 'off' | 'snow' | 'dust' | 'petals';
export type EqPreset = 'flat' | 'bass' | 'vocal' | 'night' | 'custom';

export type MusicRoute={mode:'system'|'direct'|'http'|'socks5';host:string;port:number};
export interface Settings {
  discord?: Partial<import('./desktop/discord').RpcOptions>;
  floating?: Partial<import('./desktop/options').Floating>;
  quickStart?:boolean;
  searchWidth?:number; searchHeight?:number; clipSearch?:boolean;clipAuto?:boolean;clipKaraoke?:boolean;clipBlur?:number;clipDim?:number;
  separateArtwork?:boolean; playerSide?:"left"|"right"; lyricsSide?:"left"|"right"; searchRadius?:number;resultRadius?:number;searchSkin?:'smoke'|'outline'|'mono'|'compact';
  flatStyle?:'clean'|'print'|'chrome'|'frame';flatBorder?:number;flatDepth?:number;flatSaturation?:number;
  coverStyle?:'case'|'square'|'vinyl'|'disc'|'cassette'; coverSource?:'first'|'track'|'album';
  coverRadius?:number; discSpeed?:number;caseLight?:number;
  decals?:{src:string;x:number;y:number;size:number;angle:number}[];
  waveDisabled?:string[]; waveImage?:string; waveText?:string; waveGallery?:string[]; waveSeconds?:number;waveSize?:number;
  orbStyle?:'metaballs'|'globe'|'torus'|'ripple';searchStyle?:'center'|'top'|'side';searchOpacity?:number;
  savedArtists?:string[];
  likedArtists?:string[];
  karaokeDeck?: 'inherit'|'normal'|'record'|'big';
  karaokeProgress?: ProgressStyle;
  karaokeRadius?: number;
  karaokeSpectrum?: 'bars'|'mirror'|'dots'|'curve'|'off';
  wakeBars?: number;
  wakeHeight?: number;
  wakeSensitivity?: number;
  wakeColor?: string;
  karaokeVolume?: boolean;
  karaokeHideVolume?: boolean;
  karaokeMirror?: boolean;
  karaokeBackgroundSpeed?: number;
  karaokeScene?: 'still' | 'float' | 'orbit' | 'pulse';
  karaokeDelay?: number;
  karaokeHideRails?: boolean;
  karaokeBackgroundBlur?: number;
  karaokeBlur?: number;
  karaokeMotion?: boolean;
  deck?:'normal'|'record'|'big';
  titleAlign?:'left'|'center'|'right';
  spectrum?:'bars'|'mirror'|'dots'|'curve'|'off';
  miniFill?:'theme'|'empty'|'color'|'blur';
  miniRound?:boolean;
  miniProgress?:boolean;
  rail?:'thin'|'pill'|'steps';
  proxy?:MusicRoute;
  glowSource?:'accent'|'artwork'|'custom';
  glowColor?:string;
  phonePreview?:boolean;
  phoneBlur?:number;
  phoneShade?:number;
  phoneShowArtist?:boolean;
  phoneSwipe?:boolean;
  phoneKeepPlaying?:boolean;
  phoneClient?:string;
  phonePiped?:string;
  phonePresets?:Record<string,Partial<Settings>>;
  phoneGallery?:string[];
  phoneStyle?: 'standard'|'vinyl'|'large'|'soft'|'compact'|'material';
  phonePreset?: string;
  phoneCover?: 'frame'|'edge';
  phoneShape?: 'square'|'round'|'circle';
  phoneEffect?: 'none'|'spot'|'blur';
  phoneAnimated?: boolean;
  phoneIcons?: 'filled'|'outline';
  phonePlates?: 'normal'|'glass'|'bare';
  navTransparency?: number;
  phoneBackground?: 'none'|'tint'|'artwork'|'color'|'combined'|'aurora';
  phoneImage?: string;
  showPlatforms?: boolean;
  backgroundColor?: string;
  hiddenSources?: Source[];
  miniModes?: ('line'|'fill'|'ring')[];
  showSmallCover?: boolean;
  phonePalette?: string;
  phoneColors?: {id:string; name:string; accent:string; page:string; light:boolean}[];
  phoneTabs?: 'floating'|'flat';
  phoneTitle?: 'left'|'center';
  phonePlay?: 'circle'|'plain';
  phoneStart?: 'home'|'library'|'track';
  skipSilence?:boolean;
  phoneRadio?: boolean;
  phoneList?: boolean;
  phoneQueue?: 'compact'|'normal';
  miniWidth?:number;
  miniCoverSize?:number;
  miniAvatar?:boolean;
  miniCollapse?:boolean;
  miniSwipe?:boolean;
  miniMore?:boolean;
  miniTime?:boolean;
  miniButtons?:Partial<Record<import('./miniButtons').MiniButton,boolean>>;
  miniLayout?: 'classic' | 'island' | 'vinyl' | 'studio' | 'capsule';
  miniHeight?: number;
  miniRadius?: number;
  miniOpacity?: number;
  miniBlur?: boolean;
  borderTint?: string;
  density?: 'compact' | 'normal' | 'airy';
  keys?: Partial<Record<import('./desktop/options').Action,string>>;
  theme: Theme;
  language: Language;
  sourcePriority: SourcePriority;
  crossfade: boolean;
  autoplay: boolean;
  sidebarCollapsed: boolean;
  background: BackgroundStyle;
  backgroundImage: string;
  backgroundBlur: number;
  backgroundDim: number;
  backgroundSaturation?: number;
  backgroundBrightness?: number;
  backgroundZoom?: number;
  backgroundPosition?: number;
  glow: boolean;
  glowIntensity: number;
  snow: boolean;
  animations: Animations;
  audioDeviceId: string;
  audioQuality: AudioQuality;
  normalizeVolume: boolean;
  gapless: boolean;
  accentColor: string;
  shadeLevels?: Record<string,number>;
  hiddenWave?: Record<string,{artist:string;title:string}>;
  tasteBoosts: Record<string, number>;
  /** Готовые палитры и динамический цвет под обложку. */
  colorPreset: ColorPreset;
  /** Основной шрифт интерфейса. */
  fontFamily: FontFamily;
  /** Свой шрифт (.ttf/.otf) в data URL. */
  customFont: string;
  fontWeight: FontWeight;
  /** Размер шрифта интерфейса (масштаб приложения). */
  fontSize: number;
  cornerRadius: CornerRadius;
  /** Стиль полосы прогресса в мини-плеере. */
  progressStyle: ProgressStyle;
  /** Куда вставлять новый трек в плейлист. */
  playlistInsert: PlaylistInsert;
  /** Автозапуск через app.setLoginItemSettings. */
  autoStart: boolean;
  /** Крестик прячет окно в трей, музыка продолжает играть. */
  minimizeToTray: boolean;
  /** Отключение тяжёлых анимаций. */
  resourceSaving: ResourceSaving;
  /** Кастомные ассеты (data URL). */
  customCover: string;
  customCoverEnabled: boolean;
  customVisualizer: string;
  customVisualizerEnabled: boolean;
  customCursor: string;
  customCursorEnabled: boolean;
  customSliderThumb: string;
  customSliderThumbEnabled: boolean;
  tapeStyle?: 'smoke' | 'classic';
  tapeSpeed?: number;
  surfaceBlur: number;
  /** Толщина обводки карточек (px). */
  cardBorderWidth: number;
  coverSize: CoverSize;
  /** Сколько карточек помещается в витрине (влияет на ширину карточки). */
  shelfColumns: number;
  particleEffect: ParticleEffect;
  particleSpeed: number;
  particleDensity: number;
  /** Свой CSS, применяемый поверх интерфейса. */
  customCss: string;
  eqBands?: number[];
  eqEnabled?:boolean;
  eqSaved?:{name:string;bands:number[]}[];
  tempo?: number;
  eqPreset: EqPreset;
  eqBass: number;
  eqVocal: number;
  eqTreble: number;
}

export interface LyricAnswer {
  yrc?:string;
  synced:string|null;
  plain:string|null;
  source:string;
  duration?:number;
  instrumental?:boolean;
}
export interface Track {
  artists?:{id?:string|null;name:string}[];
  albumId?:string;
  releaseDate?:string;
  pinned?:boolean;
  versions?:Omit<Track,'versions'>[];
  artistPhoto?:string;
  verifiedProfile?:string;
  followers?:number;
  plays?:number;
  views?:number;
  relatedTo?: string;
  genre?: string;
  album?: string;
  id: string;
  title: string;
  artist: string;
  artwork: string;
  duration: number;
  source: Source;
  sourceUrl?: string;
  addedAt: number;
}

export interface Playlist {
  id: string;
  name: string;
  artwork: string;
  trackIds: string[];
  createdAt: number;
  source?: SourceFilter;
}

export interface ProfileLink {
  id: string;
  type: 'telegram' | 'discord' | 'custom';
  label: string;
  url: string;
}



export interface Profile {
  pins?: string[];
  alignment?: 'left'|'center'|'right';
  hideTime?: boolean;
  hideArtists?: boolean;
  look?: import('./profile/catalog').Look;
  collection?: import('./profile/catalog').Collection;
  avatarShape?: 'circle';
  avatarRing?: boolean;
  nickname: string;
  avatar: string;
  banner: string;
  /** Персональный фон страницы профиля. */
  background: string;
  username: string;
  status: string;
  bio: string;
  /** Цвет профиля (палитра в настройках). */
  color: string;
  /** Расположение элементов в шапке профиля. */
  headerLayout: 'avatar' | 'big' | 'banner' | 'center';
  nicknameFont: string;
  nicknameEffect: string;
  links: ProfileLink[];
  createdAt: number;
  /** Роль выдаётся создателем, в интерфейсе не редактируется. */
  role: 'user' | 'developer';
}

export interface Stats {
  month?: { key:string; since:string; seconds:number; plays:Record<string,number>; genres:Record<string,string> };
  dailyPlays?: Record<string,number>;
  tracksTransferred: number;
  secondsListened: number;
  streakDays: number;
  lastListenDate: string;
  totalPlays: number;
  trackPlays: Record<string, number>;
  artistSeconds: Record<string, number>;
  trackMeta: Record<string, { title: string; artist: string; artwork: string }>;
}

export interface AppData {
  recentTracks?: Track[];
  wavePrefs?: import('./wave').WaveTags;
  waveEvents?: {key:string; fresh:boolean; newArtist:boolean; outcome:'started'|'completed'|'skipped'; liked?:boolean; repeat?:boolean}[];
  waveLast?: Record<string,number>;
  waveScores?: Record<string, number>;
  waveCooldown?: Record<string, number>;
  downloadedIds?: string[];
  profile: Profile;
  tracks: Track[];
  playlists: Playlist[];
  likedIds: string[];
  recentIds: string[];
  stats: Stats;
  settings: Settings;
}

export interface SearchCollection {
  category:'artists'|'albums'|'playlists';
  id:string;
  owner?:string;
  name:string;
  artwork:string;
  subtitle:string;
}
export interface SearchResponse {
  collections?:SearchCollection[];
  results: Track[];
  errors: Partial<Record<SourceFilter, string>>;
}

export interface StreamResponse {
  fragmented?: boolean;
  headers?: Record<string,string>;
  candidateId?:string;
  url: string;
  alternates: string[];
  via: string;
  cached: boolean;
  cors?: boolean;
  remoteUrl?: string;
  hls?: boolean;
}

export interface ImportResponse {
  name: string;
  tracks: Track[];
  source: Source;
  /** Обложка плейлиста/альбома, если сервис её отдал. */
  cover?: string;
  warning?: string;
}

export interface ToastMessage {
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface CacheInfo {
  files: number;
  bytes: number;
}

export interface StorageInfo {
  disk?: { available: number; capacity: number } | null;
  userData: string;
  cacheDir: string;
  cache: { files: number; bytes: number };
  downloads: { files: number; bytes: number };
  artwork: { files: number; bytes: number };
  other: { files: number; bytes: number };
  total: number;
}

export interface SimilarArtists {
  relatedTo?: Record<string, string>;
  artists: string[];
  tracks: Track[];
}

export interface VibeApi {
  discordRpc?:(enabled:boolean,activity:unknown)=>Promise<void>;
  mainHidden?:()=>Promise<boolean>;
  overlayWindow?:(action:string,w:number,h:number,x:number,y:number)=>Promise<void>;
  trends?:(source:string)=>Promise<Track[]>;
  bio?:(name:string)=>Promise<{text:string;url:string;image?:string;description?:string}|null>;
  scanLocal?:(mode:'files'|'folder'|'drop',files?:File[])=>Promise<Track[]>;
  showLocal?:(id:string)=>Promise<boolean>;
  zapret?:(start:boolean)=>Promise<string>;
  applyRoute?:(route:MusicRoute)=>Promise<void>;
  testRoute?:(route:MusicRoute)=>Promise<{host:string;ms:number;status:number}[]>;
  importAudio?(file:File):Promise<Track>;
  getData(): Promise<AppData>;
  saveOnExit(data: AppData): boolean;
  onBeforeExit?(read: () => AppData | null): () => void;
  setData(data: AppData): Promise<void>;
  search(query: string, source: SourceFilter, services?: Exclude<SourceFilter,'all'>[], signal?:AbortSignal, partial?:(response:SearchResponse)=>void, preferred?:Track[]): Promise<SearchResponse>;
  searchCollection?(item:SearchCollection,signal?:AbortSignal):Promise<Track[]>;
  resolveStream(track: Track, priority?: SourcePriority, quality?: AudioQuality,retry?:boolean,signal?:AbortSignal): Promise<StreamResponse>;
  prefetchStream?(track: Track, priority?: SourcePriority, quality?: AudioQuality,bufferCached?:boolean,signal?:AbortSignal): Promise<StreamResponse|void>;
  importLink(url: string): Promise<ImportResponse>;
  getCacheInfo(): Promise<CacheInfo>;
  cacheTrack(track:Track):Promise<boolean>;
  getCachedIds(ids: string[]): Promise<string[]>;
  clearCache(): Promise<CacheInfo>;
  openExternal(url: string): Promise<void>;
  saveTrack(track: Track): Promise<{ saved: boolean; path?: string }>;
  windowControl(action: 'minimize' | 'maximize' | 'close'): Promise<void>;
  logAudioError(payload: { message: string; url?: string; code?: number | string }): Promise<void>;
  pickImage(): Promise<string | null>;
  pickFont(): Promise<string | null>;
  getLyrics(track: Track,provider?:string): Promise<LyricAnswer>;
  getSimilarArtists(names: string[]): Promise<SimilarArtists>;
  getFreshReleases(names: string[]): Promise<Track[]>;
  cacheCover(payload: { url?: string; artist?: string; title?: string }): Promise<string | null>;
  getArtistPhoto(name: string): Promise<string>;
  getStorageInfo(): Promise<StorageInfo>;
  chooseCacheFolder(): Promise<string | null>;
  setCacheFolder(folder: string): Promise<void>;
  applySystemSettings(settings: { autoStart: boolean; minimizeToTray: boolean }): Promise<void>;
  setZoom(factor: number): void;
  openAppFolder(target: 'cache' | 'userData' | 'logs'): Promise<void>;
  onImportProgress(callback: (value: {done:number;total:number}) => void): () => void;
  onToast(callback: (message: ToastMessage) => void): () => void;
  onTrayToggle(callback: () => void): () => void;
}

declare global {
  interface Window {
    api: VibeApi;
    lotusMedia?: {
      update(state: import('../electron/types').MediaState): void;
      position(seconds: number, seeked: boolean): void;
      subscribe(callback: (command: import('../electron/types').MediaCommand) => void): () => void;
    };
    lotusNative?: {prepare?:(track:Track,result:StreamResponse)=>void;watchSpectrum?:(enabled:boolean)=>void;minimize:()=>void;audio:()=>HTMLAudioElement;configure:(track:Track,hls:boolean,normalize:boolean,headers?:Record<string,string>)=>void};
  }
}

