import {Portrait} from '../mobile/Portrait'
import {Face,nameStyle} from '../mobile/PortraitControls'
import {ProfileBadge} from '../components/ProfileBadge'
import './desktopProfile.css'
import { SectionTitle } from '../components/beta-ui/Presentation'
import { useState } from 'react';
import type { AppData, Profile } from '../types';
import { useT } from '../i18n';
import { EditIcon, SettingsIcon } from '../components/icons';
import {StatisticsView} from './StatisticsView';
import {Photo} from '../profile/Canvas'
import {Links} from '../components/ProfileCard';

export function ProfileView({
  data,
  onUpdateProfile,
  onOpenSettings,
}: {
  data: AppData;
  onUpdateProfile: (patch: Partial<Profile>) => void;
  onOpenSettings: () => void;
}) {
  const { t,lang } = useT();
  const [editing, edit] = useState<'nickname'|'avatar'|'banner'|null>(null)
  const p=data.profile
  const created=p.createdAt?new Date(p.createdAt).toLocaleDateString(lang==='ru'?'ru-RU':'en-GB',{day:'numeric',month:'long',year:'numeric'}):''
  return <div className="listener desk-listener h-full">
    <section className="desk-cover" onKeyDown={e=>{if(e.key==='Escape'&&editing){e.stopPropagation();edit(null)}}}>
      {editing?<Portrait initial={editing} data={data} back={()=>edit(null)} stats={()=>{}} save={patch=>{onUpdateProfile(patch);edit(null)}}/>:<>
        <div className="desk-landscape"><Photo p={p} field={p.banner?'banner':'avatar'}/></div>
        <header><h1><SectionTitle text={t('title.profile')}/></h1>
          <button aria-label={t('profile.edit')} onClick={()=>edit('nickname')}><EditIcon size={18}/></button>
        </header>
        <button className="desk-change" aria-label="Баннер" onClick={()=>edit('banner')}/>
        <div className="desk-person">
          <button className="portrait-avatar" aria-label="Фото профиля" onClick={()=>edit('avatar')}><Face p={p}/></button>
          <div>
            <button className="desk-nick" style={{...nameStyle(p),fontSize:p.nickname.length>18?'clamp(16px,4.4cqw,26px)':undefined}} onClick={()=>edit('nickname')}>{p.nickname||t('home.listener')}</button>
            {p.username&&<p>@{p.username}</p>}
            <ProfileBadge role={p.role} withLabel/>
          </div>
        </div>
        <div className="desk-info">
          {p.status&&<strong><i/>{p.status}</strong>}
          {p.bio&&<p>{p.bio}</p>}
          <Links profile={p}/>
          {created&&<small>{created}　·　#{String(p.createdAt).slice(-5)}</small>}
        </div>
      </>}
    </section>
    <div className="lp-stats">
      <header className="desk-stat-head"><h2>{lang==='ru'?'Статистика':'Statistics'}</h2>
        <button onClick={onOpenSettings}><SettingsIcon size={16}/>{t('profile.settings')}</button>
      </header>
      <StatisticsView embedded data={data}/>
    </div>
  </div>
}
