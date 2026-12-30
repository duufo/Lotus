import {nameStyle} from '../profile/nameStyle'
import { byId } from '../profile/catalog';
import { useState } from 'react';
import { ArtCanvas, Photo, useMotion } from '../profile/Canvas';
import type { CSSProperties } from 'react';
import type { Profile } from '../types';
import { cn } from '../utils';
import { Check, Clock, Globe, Link, Share2 } from './lucide';
import { ProfileBadge } from './ProfileBadge';

const linkIcons = { telegram: Share2, discord: Link, custom: Globe };

/** Классы шрифта и эффекта никнейма (см. index.css). */
export function nicknameClass(profile: Profile): string {
  return cn(
    `nick-font-${profile.nicknameFont || 'default'}`,
    `nick-effect-${profile.nicknameEffect || 'none'}`,
  );
}

export function Nick({ p }: { p: Profile }) {
  const l = p.look ?? {},
    move = useMotion();
  return (
    <span
      data-still={!move}
      data-blend={l.blend}
      className={cn('lp-nick', nicknameClass(p))}
      style={
        {
          ...nameStyle(p),
          '--ink': l.ink || '#ffffff',
          '--end': l.end || p.color,

          filter: l.shine ? 'drop-shadow(0 0 ' + l.shine + 'px ' + (l.ink || p.color) + ')' : undefined,
        } as CSSProperties
      }
    >
      {p.nickname || 'Слушатель'}
    </span>
  );
}

export function Avatar({ profile, size }: { profile: Profile; size: number }) {
  return (
    <span
      className="avatar-frame relative inline-flex shrink-0"
      style={{ width: size, height: size }}
    >
      <span
        className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-page bg-[#34363b] font-semibold text-white"
        style={{ fontSize: size * 0.36 }}
      >
        {profile.avatar ? (
          <Photo p={profile} field="avatar" />
        ) : (
          (profile.nickname || 'L').slice(0, 1).toUpperCase()
        )}
      </span>
      <ArtCanvas id={profile.look?.ornament} />
      <span
        className="absolute bottom-0 right-0 rounded-full border-2 border-page bg-emerald-400"
        style={{ width: Math.max(10, size * 0.22), height: Math.max(10, size * 0.22) }}
      />
    </span>
  );
}

export function Links({ profile }: { profile: Profile }) {
  const [copied, mark] = useState('');
  const links = profile.links.filter((link) => link.label || link.url);
  if (!links.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {links.map((link) => {
        const Icon = copied === link.id ? Check : linkIcons[link.type] ?? Link;
        return (
          <button
            type="button"
            disabled={!link.url}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link.url);
                mark(link.id);
                setTimeout(() => mark(''), 1600);
              } catch {
                window.prompt('Ссылка', link.url);
              }
            }}
            key={link.id}
            className="flex items-center gap-1.5 rounded-pill border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] font-bold text-white/80"
            title={'Скопировать ' + link.url}
          >
            <Icon size={16} strokeWidth={1.5} />
            {copied === link.id ? 'Скопировано' : link.label || link.type}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Живая карточка профиля: баннер, аватар со статусом, никнейм со шрифтом
 * и эффектом, @username, дата создания и привязанные ссылки.
 * Четыре макета шапки: с аватаром, большой ник, баннер-обложка, по центру.
 */
export function ProfileCard({
  profile,
  compact = false,
  showBio = true,
  className,
}: {
  profile: Profile;
  compact?: boolean;
  showBio?: boolean;
  className?: string;
}) {
  const created = new Date(profile.createdAt || Date.now()).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const layout = profile.headerLayout ?? 'avatar';
  const l = profile.look ?? {},
    move = useMotion();
  const color = profile.color || '#D4FF33';
  const first = l.first || '#292937',
    second = l.second || '#12121a';
  const style = {
    '--lp-accent': color,
    '--lp-bg': 'linear-gradient(' + (l.angle ?? 145) + 'deg,' + first + ',' + second + ')',
    '--lp-alpha': (l.alpha ?? 100) / 100,
    boxShadow: l.glow ? '0 0 ' + l.glow + 'px ' + color + '55' : undefined,
  } as CSSProperties;
  const nickSize = compact ? 'text-[22px]' : layout === 'big' ? 'text-[46px]' : 'text-[30px]';
  const avatarSize = compact ? 56 : layout === 'center' ? 96 : 84;

  const nameBlock = (
    <div className={byId.has(l.nameplate || '') ? "lp-plated" : undefined}>
      <ArtCanvas id={l.nameplate} />
      {/* Без overflow:hidden и с line-height 1.25: высокие декоративные шрифты,
          градиенты и 3D-тени не срезаются сверху и снизу. */}
      <span
        className="flex min-w-0 flex-wrap items-center gap-1.5"
        style={{ lineHeight: 1.25, paddingTop: 4 }}
      >
        <span className={cn('max-w-full break-words font-semibold', nickSize)}>
          <Nick p={profile} />
        </span>
        <ProfileBadge className="lp-role" role={profile.role} withLabel />
      </span>
      <span className="mt-0.5 block truncate text-[12px] font-medium text-dim">
        @{profile.username || profile.nickname?.toLowerCase().replace(/\s+/g, '') || 'user'}
      </span>
    </div>
  );

  const metaBlock = (
    <div className="lp-meta flex flex-wrap items-center gap-2 text-dim">
      <span className="flex items-center gap-1.5 rounded-lg bg-white/[0.05] px-2.5 py-1.5">
        <Clock size={16} strokeWidth={1.5} /> {created}
      </span>
      <span className="flex items-center gap-1.5 rounded-lg bg-white/[0.05] px-2.5 py-1.5 font-bold">
        # {String(profile.createdAt || 0).slice(-5)}
      </span>
    </div>
  );

  const selected = byId.get(l.frame || '');
  const frame = selected?.kind === 'frame' ? selected : undefined;
  // The frame artwork is exported at 4x. Its end caps include transparent
  // overlap inside the portrait, so only reserve the exterior part.
  const extent = (position: string, overlap: number) => {
    const height = Math.max(0, ...(frame?.media ?? [])
      .filter(layer => layer.position === position).map(layer => layer.height ?? 0));
    return Math.max(0, height - overlap) / 13.12 + 'cqi';
  };
  const border = frame && {
    '--cap-top': extent('top', 380),
    '--cap-bottom': extent('bottom', 180),
  } as CSSProperties;
  return (
    <div className={cn('lp-shell', className)}>
      <div className={frame ? 'lp-bordered' : undefined} style={border}>
        <div
          className="lp-card"
          style={style}
          data-moving={move && l.animate}
          onPointerMove={(e) => {
            if (!move || !l.parallax) return;
            const el = e.currentTarget,
              r = el.getBoundingClientRect();
            el.style.setProperty('--dx', ((e.clientX - r.left) / r.width - 0.5) * 6 + '%');
            el.style.setProperty('--dy', ((e.clientY - r.top) / r.height - 0.5) * 6 + '%');
          }}
          onPointerLeave={(e) => {
            e.currentTarget.style.removeProperty('--dx');
            e.currentTarget.style.removeProperty('--dy');
          }}
        >
          <div className="lp-base" />
          <Photo p={profile} field="background" />
          <div className={cn('lp-cover relative w-full', compact ? 'h-28' : 'h-48')}>
            <div className="lp-pan" data-pan={move && l.parallax}>
              <Photo p={profile} field="banner" />
            </div>
            <div className="lp-fade" />
            {layout === 'banner' && (
              <div className="absolute inset-x-0 bottom-0 flex items-end gap-3 p-4">
                <Avatar profile={profile} size={compact ? 44 : 64} />
                <div className="min-w-0 flex-1 pb-0.5">{nameBlock}</div>
              </div>
            )}
          </div>

          <div className={cn('relative px-4', compact ? 'pb-4' : 'pb-5')}>
            {layout === 'avatar' && (
              <div className="lp-identity flex items-start gap-3">
                <Avatar profile={profile} size={avatarSize} />
                <div className="min-w-0 flex-1 pb-1">{nameBlock}</div>
              </div>
            )}

            {layout === 'big' && (
              <div className="pt-3">
                <div className="-mt-14 mb-2"><Avatar profile={profile} size={avatarSize} /></div>
                {nameBlock}
              </div>
            )}

            {layout === 'center' && (
              <div className="-mt-12 flex flex-col items-center text-center">
                <Avatar profile={profile} size={avatarSize} />
                <div className="mt-2 flex flex-col items-center">{nameBlock}</div>
              </div>
            )}

            <div className="mt-3">{metaBlock}</div>

            {profile.status && (
              <div
                className={cn(
                  'mt-3 flex items-center gap-2 text-[12px] text-white/80',
                  layout === 'center' && 'justify-center',
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                <span className="truncate">{profile.status}</span>
              </div>
            )}

            {showBio && profile.bio && (
              <p
                className={cn(
                  'mt-2.5 text-[12px] leading-relaxed text-dim',
                  layout === 'center' && 'text-center',
                )}
              >
                {profile.bio}
              </p>
            )}

            {profile.links.length > 0 && (
              <div className={cn('mt-3', layout === 'center' && 'flex justify-center')}>
                <Links profile={profile} />
              </div>
            )}
          </div>
          <ArtCanvas key={l.effect} id={l.effect} />
        </div>
        <ArtCanvas id={frame?.id} />
      </div>
    </div>
  );
}
