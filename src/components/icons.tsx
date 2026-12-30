import mark from '../assets/lotus-small.png';
import lotusArtwork from '../assets/lotus.png';
import {
  Repeat1,
  type Icon,
  type IconProps,
  Heart,
  House,
  Search,
  LibraryBig,
  Import,
  UserRound,
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Shuffle,
  Repeat,
  HeartCrack,
  Download,
  ListMusic,
  Share2,
  Link,
  Ellipsis,
  ChevronDown,
  ChevronLeft,
  Minus,
  Square,
  X,
  Sparkles,
  Clock,
  Flame,
  Trash,
  Plus,
  Volume2,
  Check,
  TriangleExclamationPoint,
  Disc3,
  Settings,
  MicVocal,
  ListEnd,
  Maximize2,
  VolumeX,
  Sun,
  Moon,
  Image,
  Pencil,
  SlidersHorizontal,
  Globe,
  RefreshCw,
  Info,
  ChartColumn,
  Menu,
  Smartphone,
  LayoutGrid,
  List,
  EighthNotes,
  ArrowRight,
} from './lucide';

type Props = IconProps;

function glyph(Shape: Icon, solid = false) {
  return function LotusGlyph({ size = 22, ...props }: Props) {
    return <Shape aria-hidden size={size} fill={solid ? 'currentColor' : 'none'} {...props} />;
  };
}

export const HomeIcon = glyph(House);
export const SearchIcon = glyph(Search);
export const LibraryIcon = glyph(LibraryBig);
export const ImportIcon = glyph(Import);
export const UserIcon = glyph(UserRound);
export const PlayIcon = glyph(Play, true);
export const PauseIcon = glyph(Pause, true);
export const NextIcon = glyph(SkipForward, true);
export const PrevIcon = glyph(SkipBack, true);
export const ShuffleIcon = glyph(Shuffle);
export const RepeatIcon = ({ one, size = 22, ...props }: Props & { one?: boolean }) => {
  const Shape = one ? Repeat1 : Repeat;
  return <Shape size={size} {...props} />;
};
export const DislikeIcon = ({ size = 22, ...props }: Props) => (
  <HeartCrack aria-hidden data-reaction="dislike" size={size} {...props} />
);
export const DownloadIcon = glyph(Download);
export const PlaylistIcon = glyph(ListMusic);
export const ShareIcon = glyph(Share2);
export const SourceIcon = glyph(Link);
export const MoreIcon = glyph(Ellipsis);
export const ChevronDownIcon = glyph(ChevronDown);
export const ChevronLeftIcon = glyph(ChevronLeft);
export const MinusIcon = glyph(Minus);
export const SquareIcon = glyph(Square);
export const CloseIcon = glyph(X);
export const SparklesIcon = glyph(Sparkles);
export const ClockIcon = glyph(Clock);
export const FlameIcon = glyph(Flame);
export const TrashIcon = glyph(Trash);
export const PlusIcon = glyph(Plus);
export const VolumeIcon = glyph(Volume2);
export const CheckIcon = glyph(Check);
export const AlertIcon = glyph(TriangleExclamationPoint);
export const DiscIcon = glyph(Disc3);
export const SettingsIcon = glyph(Settings);
export const MicIcon = glyph(MicVocal);
export const QueueIcon = glyph(ListEnd);
export const ExpandIcon = glyph(Maximize2);
export const VolumeMuteIcon = glyph(VolumeX);
export const SunIcon = glyph(Sun);
export const MoonIcon = glyph(Moon);
export const ImageIcon = glyph(Image);
export const EditIcon = glyph(Pencil);
export const SlidersIcon = glyph(SlidersHorizontal);
export const GlobeIcon = glyph(Globe);
export const RefreshIcon = glyph(RefreshCw);
export const InfoIcon = glyph(Info);
export const StatsIcon = glyph(ChartColumn);
export const MenuIcon = glyph(Menu);
export const PhoneIcon = glyph(Smartphone);
export const GridIcon = glyph(LayoutGrid);
export const ListIcon = glyph(List);
export const MusicIcon = glyph(EighthNotes);
export const ArrowIcon = glyph(ArrowRight);
export const HeartIcon = ({ filled, size = 22, ...props }: Props & { filled?: boolean }) => (
  <Heart
    aria-hidden
    data-reaction={filled === undefined ? undefined : 'like'}
    data-liked={!!filled}
    size={size}
    fill={filled ? 'currentColor' : 'none'}
    {...props}
  />
);

export const LotusIcon = ({ size = 24, className }: Props) => (
  <img
    src={size < 80 ? mark : lotusArtwork}
    alt=""
    width={size}
    height={size}
    className={className}
    draggable={false}
  />
);
