import { useId, useRef } from 'react';
import {Play} from './lucide';
import type { View, Profile, Settings } from '../types';
import { useT } from '../i18n';
import { Avatar, ProfileCard } from './ProfileCard';
import { StatsIcon, HomeIcon, LibraryIcon, LotusIcon, SearchIcon, SettingsIcon } from './icons';
import { useReducedMotion } from './beta-ui/useReducedMotion';
import GooeyNav from './GooeyNav';

type Props = {
  view: View; onView: (view: View) => void; onSearch: () => void;
  profile: Profile; miniLayout: Settings['miniLayout']; light: boolean; motion: boolean;
};

export function Sidebar({ view, onView, profile, onSearch, miniLayout, light, motion }: Props) {
  const { t, lang } = useT();
  const miniId = useId();
  const mini = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const links: [View, string, React.ReactNode][] = [
    ['home', t('nav.home'), <HomeIcon size={21}/>],
    ['player', lang === 'ru' ? 'Плеер' : 'Player', <Play size={21}/>],
    ['search', t('nav.search'), <SearchIcon size={21}/>],
    ['library', t('nav.library'), <LibraryIcon size={21}/>],
    ['stats', t('title.stats'), <StatsIcon size={21}/>],
    ['settings', t('nav.settings'), <SettingsIcon size={21}/>],
    ['profile', t('nav.profile'), <Avatar profile={profile} size={32}/>],
  ];
  return <aside className="bits-rail">
    <button className="bits-logo" aria-label="Lotus" onClick={()=>onView('home')}><LotusIcon size={36}/></button>
    <GooeyNav key={String(reduced||!motion)} className="lotus-goo" frame={false} theme={light?'light':'dark'}
      still={reduced||!motion} size="lg" animationTime={360} spread={24} particleCount={10}
      items={links.map(([key,label,icon])=>({label,icon,popoverTarget:key==='profile'?miniId:undefined}))}
      activeIndex={Math.max(0,links.findIndex(([key])=>key===view))}
      onChange={index=>{const key=links[index][0]; if(key==='search')onSearch();else onView(key)}}/>
    <div popover="auto" ref={mini} id={miniId} className="lp-popover" aria-label={t('nav.profile')}>
      <ProfileCard profile={{ ...profile, headerLayout: 'avatar' }} />
      <button className="lp-open-profile" onClick={() => {
        mini.current?.hidePopover();
        onView('profile');
      }}>
        {lang === 'ru' ? 'Открыть профиль' : 'Open profile'}
      </button>
    </div>
  </aside>;
}
