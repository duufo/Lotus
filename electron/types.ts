export type Source = 'soundcloud' | 'spotify' | 'yandex' | 'itunes' | 'local';
export type SourceFilter = 'all' | 'soundcloud' | 'spotify' | 'yandex' | 'itunes';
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
export type ProgressStyle = 'wave' | 'line' | 'dots' | 'neon';
export type PlaylistInsert = 'start' | 'end';
export type ResourceSaving = 'off' | 'minimized' | 'background';
export type CoverSize = 'compact' | 'standard' | 'large';
export type ParticleEffect = 'off' | 'snow' | 'dust' | 'petals';
export type EqPreset = 'flat' | 'bass' | 'vocal' | 'night' | 'custom';

export type MusicRoute={mode:'system'|'direct'|'http'|'socks5';host:string;port:number};
export interface Settings {
  coverStyle?: 'case' | 'square' | 'vinyl' | 'disc' | 'cassette';
  deck?: 'normal' | 'record' | 'big';
  proxy?:MusicRoute;
  glowSource?:'accent'|'artwork'|'custom';
  glowColor?:string;
  miniLayout?: 'classic' | 'island' | 'vinyl' | 'studio';
  miniHeight?: number;
  miniRadius?: number;
  miniOpacity?: number;
  miniBlur?: boolean;
  borderTint?: string;
  density?: 'compact' | 'normal' | 'airy';
  keys?: Partial<Record<'play'|'next'|'prev'|'search',string>>;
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
  /** Акцентный цвет интерфейса (hex). */
  accentColor: string;
  /** Веса артистов для «Моей волны» (устаревший ручной режим, теперь обучается сам). */
  shadeLevels?: Record<string,number>;
  hiddenWave?: Record<string,{artist:string;title:string}>;
  tasteBoosts: Record<string, number>;
  /** Готовые палитры и динамический цвет под обложку. */
  colorPreset: ColorPreset;
  orbStyle?: 'metaballs' | 'globe' | 'torus' | 'ripple';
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
  karaokeScene?: 'still' | 'float' | 'orbit' | 'pulse';
  karaokeDelay?: number;
  karaokeHideRails?: boolean;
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
  eqPreset: EqPreset;
  eqBass: number;
  eqVocal: number;
  eqTreble: number;
}

export interface Track {
  plays?:number;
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

export type MediaCommand =
  | { action: 'play' | 'pause' | 'toggle' | 'stop' | 'next' | 'previous' | 'show' }
  | { action: 'seek' | 'position' | 'volume'; value: number }
  | { action: 'shuffle'; value: boolean }
  | { action: 'repeat'; value: 'off' | 'one' | 'all' };

export interface MediaState {
  track: Pick<Track, 'id' | 'title' | 'artist' | 'artwork' | 'album'> | null;
  duration: number;
  playing: boolean;
  volume: number;
  shuffle: boolean;
  repeat: 'off' | 'one' | 'all';
  rate: number;
  hasQueue: boolean;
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
  /** Прослушанное время в секундах; в интерфейсе показывается в минутах. */
  secondsListened: number;
  streakDays: number;
  lastListenDate: string;
  totalPlays: number;
  /** id трека → сколько раз запускали. */
  trackPlays: Record<string, number>;
  /** артист → суммарные секунды прослушивания. */
  artistSeconds: Record<string, number>;
  /** лёгкие метаданные треков для топов, даже если трек не в медиатеке. */
  trackMeta: Record<string, { title: string; artist: string; artwork: string }>;
}

export interface AppData {
  recentTracks?: Track[];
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

export interface SearchResponse {
  results: Track[];
  errors: Partial<Record<SourceFilter, string>>;
}

export interface StreamResponse {
  url: string;
  alternates: string[];
  via: string;
  cached: boolean;
  cors?: boolean;
  /** Исходный удалённый URL потока (https), если он был получен. */
  remoteUrl?: string;
  /** Поток был HLS-плейлистом и склеен в локальный файл. */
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
  userData: string;
  cacheDir: string;
  cache: { files: number; bytes: number };
  downloads: { files: number; bytes: number };
  artwork: { files: number; bytes: number };
  other: { files: number; bytes: number };
  total: number;
}
