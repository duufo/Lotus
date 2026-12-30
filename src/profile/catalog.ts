import collectibles from './collectibles.json';
import type { Profile } from '../types';
export type Media = 'avatar' | 'banner' | 'background';
export type Crop = { x: number; y: number; zoom: number; opacity: number; shade: number };
export type Layer = 'ornament' | 'frame' | 'effect' | 'nameplate';
export type Look = {
  first?: string;
  second?: string;
  angle?: number;
  animate?: boolean;
  glow?: number;
  alpha?: number;
  ink?: string;
  end?: string;
  shine?: number;
  blend?: boolean;
  parallax?: boolean;
  crops?: Partial<Record<Media, Crop>>;
} & Partial<Record<Layer, string>>;
export type Outfit = Pick<
  Profile,
  | 'banner'
  | 'background'
  | 'headerLayout'
  | 'color'
  | 'nicknameEffect'
  | 'nicknameFont'
  | 'look'
>;
export type Collection = {
  favorites?: string[];
  recent?: string[];
  sets?: { name: string; value: Outfit }[];
};
export const empty: Outfit = {
  banner: '',
  background: '',
  headerLayout: 'avatar',
  color: '#D4FF33',
  nicknameEffect: 'none',
  nicknameFont: 'default',
  look: {},
};
export function outfit({
  banner,
  background,
  headerLayout,
  color,
  nicknameEffect,
  nicknameFont,
  look,
}: Profile): Outfit {
  return {
    banner,
    background,
    headerLayout,
    color,
    nicknameEffect,
    nicknameFont,
    look,
  };
}
export const palettes = [
  ['Ханами', '#523844', '#521c31', '#ffafd5'],
  ['Сверхновая', '#363052', '#1b4552', '#a997ff'],
  ['Лейбл', '#44521b', '#174a3c', '#d5ff54'],
  ['Магма', '#52411c', '#52170d', '#ffcb59'],
  ['Оранжерея', '#3c4f2a', '#0f3c2e', '#bbf782'],
  ['Полюс', '#445152', '#173152', '#d4feff'],
  ['Аркада', '#522046', '#261d52', '#ff65da'],
  ['Шторм', '#255152', '#102852', '#74fcff'],
  ['Прилив', '#24524c', '#002d42', '#71ffed'],
  ['Карамель', '#524d37', '#522a3a', '#fff0ad'],
  ['Собор', '#524a34', '#402c15', '#ffe6a1'],
  ['Ноктюрн', '#4b3c52', '#371752', '#ebbdff'],
] as const;
export const layers = {
  ornament: 'Украшение аватара',
  frame: 'Рамка',
  effect: 'Эффект профиля',
  nameplate: 'Плашка имени',
};
export type Kind = keyof typeof layers;
export const kinds = Object.keys(layers) as Kind[];
export type Art = {
  id: string;
  name: string;
  kind: Kind;
  media: { file: string; position: string; height?: number; once?: boolean }[];
  still?: string | null;
};
export const catalog = collectibles as Art[];
export const byId = new Map(catalog.map(item => [item.id, item]));
export function wear(p: Profile, item: Art): Profile {
  return { ...p, look: { ...p.look, [item.kind]: item.id } };
}

// Prefer shared collection names when the archive has matching pieces.
export function surprise(p: Profile): Profile {
  const look = { ...p.look };
  const words = new Set<string>();
  const tokens = (name: string) => name.toLowerCase().match(/[a-z0-9]{4,}/g) ?? [];
  const picks: string[] = [];
  for (const kind of kinds) {
    const options = catalog.filter(item => item.kind === kind && item.id !== look[kind]);
    const related = options.filter(item => tokens(item.name).some(word => words.has(word)));
    const pool = related.length ? related : options;
    const item = pool[Math.floor(Math.random() * pool.length)];
    tokens(item.name).forEach(word => words.add(word));
    look[kind] = item.id;
    picks.push(item.id);
  }
  const recent = [...new Set([...picks, ...(p.collection?.recent ?? [])])].slice(0, 100);
  return { ...p, look, collection: { ...p.collection, recent } };
}
export function crop(p: Profile, m: Media): Crop {
  return (
    p.look?.crops?.[m] ?? {
      x: 50,
      y: 50,
      zoom: 100,
      opacity: m === 'background' ? 45 : 100,
      shade: m === 'banner' ? 10 : 0,
    }
  );
}
