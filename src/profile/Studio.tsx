import { SquishSwitch } from '../components/beta-ui/SquishSwitch';
import { Fader } from '../components/beta-ui/Fader';
import {
  Check,
  ChevronRight,
  Shuffle,
  Heart,
  Image as ImageIcon,
  Maximize2,
  Plus,
  RotateCcw,
  Trash,
  X,
} from '../components/lucide';
import { useEffect, useRef, useState } from 'react';
import { Avatar, Nick, ProfileCard } from '../components/ProfileCard';
import type { Profile, ProfileLink } from '../types';
import {
  byId,
  catalog,
  crop,
  empty,
  layers,
  outfit,
  kinds,
  palettes,
  surprise,
  wear,
  type Art,
  type Collection,
  type Kind,
  type Look,
  type Media,
} from './catalog';
import { ArtCanvas, motion, useMotion } from './Canvas';
import { NICK_EFFECTS, NICK_FONTS } from './fonts';


function Tile({ item, p }: { item: Art; p: Profile }) {
  if (item.kind === 'ornament') return <Avatar profile={wear(p, item)} size={53} />;
  return (
    <span className="lp-mini" data-kind={item.kind}>
      <ArtCanvas id={item.id} />
    </span>
  );
}
function Picker({
  p,
  kind,
  close,
  select,
  collect,
}: {
  p: Profile;
  kind: Kind;
  close: () => void;
  select: (item: Art) => void;
  collect: (c: Collection) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, search] = useState(''),
    [group, filter] = useState('');
  const { favorites = [], recent = [] } = p.collection ?? {};
  const [choice, choose] = useState(
    byId.get(p.look?.[kind] || '') ?? catalog.find((i) => i.kind === kind)!,
  );
  const items = catalog.filter(
    (i) =>
      i.kind === kind &&
      i.name.toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (!group ||
        (group === 'fav' && favorites.includes(i.id)) ||
        (group === 'last' && recent.includes(i.id))),
  );
  if (group === 'last') items.sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id));
  const test = wear(p, choice);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="lp-picker"
      aria-label={layers[kind]}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="lp-modal">
        <div className="lp-row">
          <h2>{layers[kind]}</h2>
          <button onClick={close} aria-label="Закрыть">
            <X size={16} />
          </button>
        </div>
        <div className="lp-browser">
          <div className="lp-list">
            <div className="lp-row">
              <input
                type="search"
                placeholder="Поиск"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <select aria-label="Коллекция" value={group} onChange={(e) => filter(e.target.value)}>
                <option value="">Все украшения</option>
                <option value="fav">Избранное</option>
                <option value="last">Недавние</option>
              </select>
            </div>
            <div className="lp-gallery" key={query + group}>
              {items.map((i) => (
                <div key={i.id}>
                  <button className="lp-tile" aria-label={i.name} aria-pressed={i === choice} onClick={() => choose(i)}>
                    <Tile item={i} p={p} />
                    <small>{i.name}</small>
                  </button>
                  <button
                    className="lp-fav"
                    aria-label={'Избранное · ' + i.name}
                    aria-pressed={favorites.includes(i.id)}
                    onClick={() =>
                      collect({
                        favorites: favorites.includes(i.id)
                          ? favorites.filter((id) => id !== i.id)
                          : [i.id, ...favorites],
                      })
                    }
                  >
                    <Heart size={16} fill={favorites.includes(i.id) ? 'currentColor' : 'none'} />
                  </button>
                </div>
              ))}
              {!items.length && <p>Здесь пока пусто</p>}
            </div>
          </div>
          <div className="lp-fit" key={choice.id}>
            {kind === 'ornament' ? (
              <div className="lp-sizes">
                <Avatar profile={test} size={146} />
                <div>
                  {[64, 40, 26].map((n) => (
                    <Avatar key={n} profile={test} size={n} />
                  ))}
                </div>
              </div>
            ) : (
              <ProfileCard profile={test} />
            )}
            <small>Discord Nitro</small>
            <h2>{choice.name}</h2>
          </div>
        </div>
        <div className="lp-row">
          <button onClick={close}>Отмена</button>
          <button className="lp-primary" onClick={() => select(choice)}>
            Выбрать
          </button>
        </div>
      </div>
    </dialog>
  );
}

function Hex({ title, value, change }: { title: string; value: string; change: (v: string) => void }) {
  const [txt, set] = useState(value);
  useEffect(() => set(value), [value]);
  const [expanded,expand]=useState(false);
  const channels=[1,3,5].map(i=>parseInt(value.slice(i,i+2),16)||0);
  return <div className="lp-color">
    <div className="lp-row">
      {title}
      <span className="lp-hex">
        <button type="button" className="lp-color-preview" aria-label={title} aria-expanded={expanded}
          style={{backgroundColor:value}} onClick={()=>expand(!expanded)}/>
        <input aria-label={title+' HEX'} value={txt} onBlur={()=>set(value)} maxLength={7}
          onChange={e=>{
            const next=e.target.value;
            set(next);
            if(/^#?[a-f0-9]{6}$/i.test(next))change('#'+next.replace('#',''));
          }}/>
      </span>
    </div>
    {expanded && <div className="lp-rgb" role="group" aria-label={title}>
      {['Красный','Зелёный','Синий'].map((name,i)=>
        <Fader key={name} label={name} display={String(channels[i])} min={0} max={255} value={channels[i]}
          onChange={v=>change('#'+channels.map((c,j)=>(i===j?v:c).toString(16).padStart(2,'0')).join(''))}/>
      )}
    </div>}
  </div>;
}
async function extract(src: string) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.drawImage(img, 0, 0, 32, 32);
  const pixels = ctx.getImageData(0, 0, 32, 32).data;
  const colors = [0, 1].map((side) => {
    const rgb = [0, 0, 0];
    let count = 0;
    for (let i = side * 2048; i < (side + 1) * 2048; i += 4)
      if (pixels[i + 3] > 64) {
        count++;
        rgb.forEach((v, j) => (rgb[j] = v + pixels[i + j]));
      }
    return (
      '#' +
      rgb
        .map((v) =>
          Math.round((v / Math.max(1, count)) * 0.52)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
    );
  });
  return { first: colors[0], second: colors[1] };
}
const categories = ['Оформление', 'Фото и фон', 'Цвета', 'Никнейм', 'О себе', 'Мои комплекты'];
export function ProfileStudio({
  profile,
  apply,
}: {
  profile: Profile;
  apply: (v: Partial<Profile>) => void;
}) {
  const [p, set] = useState(profile),
    [tab, go] = useState(0),
    [kind, open] = useState<Kind>(),
    [name, rename] = useState(''),
    [error, warn] = useState(''),
    [replay, play] = useState(0);
  const large = useRef<HTMLDialogElement>(null);
  const move = useMotion();
  const dirty = p !== profile;
  const previous = useRef(profile);
  useEffect(() => {
    const old = previous.current;
    previous.current = profile;
    set((current) => (current === old ? profile : current));
  }, [profile]);
  const patch = (v: Partial<Profile>) => set((old) => ({ ...old, ...v }));
  const l = p.look ?? {},
    col = p.collection ?? {},
    sets = col.sets ?? [];
  const look = (v: Look) => set((old) => ({ ...old, look: { ...old.look, ...v } }));
  const collect = (v: Collection) => patch({ collection: { ...col, ...v } });
  const select = (item: Art) => {
    set({
      ...wear(p, item),
      collection: {
        ...col,
        recent: [item.id, ...(col.recent ?? []).filter((id) => id !== item.id)].slice(0, 100),
      },
    });
    open(undefined);
  };
  const slider = (title: string, v: number, change: (v: number) => void, max = 100, min = 0) => (
    <Fader key={title} label={title} display={String(v)} min={min} max={max} value={v} onChange={change}/>
  );
  const toggle = (title: string, v: boolean | undefined, change: (v: boolean) => void) => (
    <button type="button" className="setting-switch lp-row" role="switch" aria-checked={!!v} onClick={()=>change(!v)}>
      {title}
      <SquishSwitch checked={!!v} animate={move}/>
    </button>
  );
  function section(k: Kind) {
    const active = byId.get(l[k] || '');
    return (
      <div key={k} className="lp-layer">
        <button className="lp-choose" onClick={() => open(k)}>
          <span className="lp-sample" data-kind={k}>
            <Tile
              p={p}
              item={active || catalog.filter((i) => i.kind === k)[Object.keys(layers).indexOf(k) * 2]}
            />
          </span>
          <span>
            {layers[k]}
            <small>{active ? active.name : catalog.filter((i) => i.kind === k).length + ' вариантов'}</small>
          </span>
          <ChevronRight size={16} />
        </button>
        {active && (
          <button
            aria-label={'Снять · ' + active.name}
            onClick={() => look({ [k]: undefined })}
          >
            <X size={16} />
          </button>
        )}
      </div>
    );
  }
  function media(field: Media, title: string) {
    const value = p[field],
      opts = crop(p, field);
    function update(src: string) {
      set((old) => ({
        ...old,
        [field]: src,
        look: {
          ...old.look,
          crops: { ...old.look?.crops, [field]: undefined },
        },
      }));
    }
    return (
      <div className="lp-box" data-profile-media={field} key={field}>
        <h3>{title}</h3>
        <div className="lp-row">
          <input
            type="url"
            aria-label={title + ' URL'}
            placeholder={value.startsWith('data:') ? 'Файл загружен' : 'https://…'}
            value={value.startsWith('data:') ? '' : value}
            onChange={(e) => update(e.target.value.trim())}
          />
          <label className="lp-file">
            <ImageIcon size={16} /> Файл
            <input
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp,image/avif"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const read = new FileReader();
                read.onload = async () => {
                  const img = new Image();
                  img.src = String(read.result);
                  try {
                    await img.decode();
                    update(img.src);
                    warn('');
                  } catch {
                    warn('Файл не распознан');
                  }
                };
                read.onerror = () => warn('Не удалось прочитать файл');
                read.readAsDataURL(file);
                e.target.value = '';
              }}
            />
          </label>
          {value && (
            <button onClick={() => update('')} aria-label={'Удалить ' + title}>
              <X size={16} />
            </button>
          )}
        </div>
        {value && (
          <>
            {(['zoom', 'x', 'y', 'opacity', 'shade'] as const).map((key, i) => (
              <div key={key}>
                {slider(
                  ['Масштаб', 'По горизонтали', 'По вертикали', 'Непрозрачность', 'Затемнение'][i],
                  opts[key],
                  (n) => look({ crops: { ...l.crops, [field]: { ...opts, [key]: n } } }),
                  i === 0 ? 350 : 100,
                  i === 0 ? 100 : 0,
                )}
              </div>
            ))}
          </>
        )}
      </div>
    );
  }
  function identity(key: 'nickname' | 'username' | 'bio' | 'status', title: string, maxLength: number) {
    const props = {
      value: p[key],
      maxLength,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        patch({
          [key]: key === 'username' ? e.target.value.toLowerCase().replace(/\s/g, '') : e.target.value,
        }),
    };
    return (
      <label>
        {title}
        {key === 'bio' ? (
          <textarea {...props} />
        ) : (
          <input data-nickname={key === 'nickname' || undefined} {...props} />
        )}
      </label>
    );
  }
  const link = (id: string, v: Partial<ProfileLink>) =>
    patch({ links: p.links.map((i) => (i.id === id ? { ...i, ...v } : i)) });
  return (
    <div className="lp-studio">
      <div className="lp-toolbar">
        {categories.map((s, i) => (
          <button
            key={s}
            aria-pressed={tab === i}
            onClick={() => {
              go(i);
              warn('');
            }}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="lp-columns">
        <div className="lp-preview">
          <div className="lp-row">
            <button
              onClick={() => {
                large.current?.showModal();
                play(replay + 1);
              }}
            >
              <Maximize2 size={16} /> Развернуть
            </button>
            <button onClick={() => play(replay + 1)}>
              <RotateCcw size={16} /> Повторить
            </button>
          </div>
          <div className="lp-viewport">
            <ProfileCard key={replay} profile={p} />
          </div>
          <div className="lp-actions">
            <button
              aria-label="Сбросить оформление"
              onClick={() => {
                patch(empty);
                warn('');
              }}
            >
              Сбросить
            </button>
            <button disabled={!dirty} onClick={() => set(profile)}>
              Отмена
            </button>
            <button
              disabled={!dirty}
              className="lp-primary"
              onClick={() => {
                const next = { ...p, nickname: p.nickname.trim() || 'Слушатель' };
                set(profile);
                apply(next);
                play(replay + 1);
              }}
            >
              <Check size={16} /> Применить
            </button>
          </div>
        </div>
        <div
          className="lp-fields"
          data-view={['layers', 'photos', 'colors', 'type', 'about', 'kits'][tab]}
          key={tab}
        >
          {tab === 0 && (
            <>
              <div className="lp-box">
                <button className="lp-primary lp-surprise" onClick={() => set(surprise)}>
                  <Shuffle size={18} /> Удиви меня
                </button>
                {kinds.map(section)}
                {toggle('Анимации на устройстве', move, motion)}
              </div>
              <div className="lp-box">
                <h3>Макет</h3>
                <div className="lp-grid">
                  {(['avatar', 'big', 'banner', 'center'] as const).map((v, i) => (
                    <button
                      key={v}
                      aria-pressed={(p.headerLayout ?? 'avatar') === v}
                      onClick={() => patch({ headerLayout: v })}
                    >
                      <span aria-hidden="true" className="lp-layout" data-layout={v} />
                      {['С аватаром', 'Большой ник', 'Обложка', 'По центру'][i]}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          {tab === 1 && (
            <>
              {media('avatar', 'Аватар')}
              {media('banner', 'Баннер')}
              <div className="lp-box">
                {toggle('Параллакс', l.parallax, (v) => look({ parallax: v }))}
              </div>
              {media('background', 'Фон')}
            </>
          )}
          {tab === 2 && (
            <div className="lp-box">
              <h3>Палитра</h3>
              <div className="lp-swatches">
                {palettes.map(([title, first, second, color]) => (
                  <button
                    key={title}
                    aria-label={title}
                    aria-pressed={p.color?.toLowerCase() === color && l.first === first && l.second === second}
                    style={{ backgroundImage: `linear-gradient(90deg, ${first} 45%, ${second} 45% 80%, ${color} 80%)` }}
                    onClick={() => patch({ color, look: { ...l, first, second } })}
                  />
                ))}
              </div>
              <Hex title="Основной" value={l.first || '#292937'} change={(first) => look({ first })} />
              <Hex title="Второй" value={l.second || '#12121a'} change={(second) => look({ second })} />
              <Hex title="Акцент" value={p.color} change={(color) => patch({ color })} />
              {slider('Угол', l.angle ?? 145, (angle) => look({ angle }), 360)}
              {slider('Свечение', l.glow ?? 0, (glow) => look({ glow }), 40)}
              {slider('Непрозрачность', l.alpha ?? 100, (alpha) => look({ alpha }))}
              {toggle('Перелив', l.animate, (animate) => look({ animate }))}
              {(['banner', 'avatar'] as const).map(
                (key) =>
                  p[key] && (
                    <button
                      key={key}
                      onClick={async () => {
                        try {
                          look(await extract(p[key]));
                          warn('');
                        } catch {
                          warn('Не удалось прочитать цвета. Загрузите изображение файлом.');
                        }
                      }}
                    >
                      Цвета из {key === 'avatar' ? 'аватара' : 'баннера'}
                    </button>
                  ),
              )}
            </div>
          )}
          {tab === 3 && (
            <>
              <div className="lp-box">
                {identity('nickname', 'Никнейм', 24)}
                <Hex title="Цвет" value={l.ink || '#ffffff'} change={(ink) => look({ ink })} />
                {toggle('Градиент', l.blend, (blend) => look({ blend }))}
                {l.blend && <Hex title="Второй" value={l.end || p.color} change={(end) => look({ end })} />}
                {slider('Свечение', l.shine ?? 0, (shine) => look({ shine }), 16)}
              </div>
              {(['nicknameFont', 'nicknameEffect'] as const).map((field, i) => (
                <div key={field} className="lp-box">
                  <h3>{i ? 'Эффект' : 'Шрифт'}</h3>
                  <div className="lp-grid">
                    {(i
                      ? NICK_EFFECTS
                      : NICK_FONTS.filter(
                          (f) =>
                            !/[а-яё]/i.test(p.nickname) ||
                            !['spray', 'beastly', 'retro', 'monoton', 'orbitron'].includes(f.key),
                        )
                    ).map((f) => (
                      <button
                        key={f.key}
                        aria-pressed={p[field] === f.key}
                        onClick={() => patch({ [field]: f.key })}
                      >
                        <Nick p={{ ...p, [field]: f.key }} />
                        <small>{f.label}</small>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}
          {tab === 4 && (
            <>
              <div className="lp-box">
                {identity('nickname', 'Никнейм', 24)}
                {identity('username', 'Имя пользователя', 24)}
                {identity('status', 'Статус', 60)}
                {identity('bio', 'Описание', 220)}
              </div>
              <div className="lp-box">
                <h3>Ссылки</h3>
                <div className="lp-row lp-add-links">
                  {(['telegram', 'discord', 'custom'] as const).map((type, i) => {
                    const label = ['Telegram', 'Discord', 'Сайт'][i];
                    return (
                      <button
                        key={type}
                        onClick={() =>
                          patch({ links: [...p.links, { type, label, url: '', id: 'ln:' + Date.now() }] })
                        }
                      >
                        <Plus size={16} /> {label}
                      </button>
                    );
                  })}
                </div>
                {p.links.map((v) => (
                  <div key={v.id}>
                    <div className="lp-row">
                      <input
                        aria-label="Название"
                        value={v.label}
                        onChange={(e) => link(v.id, { label: e.target.value })}
                      />
                      <button
                        aria-label="Удалить ссылку"
                        onClick={() => patch({ links: p.links.filter((j) => j !== v) })}
                      >
                        <Trash size={16} />
                      </button>
                    </div>
                    <input
                      aria-label="URL"
                      value={v.url}
                      placeholder="https://…"
                      onChange={(e) => link(v.id, { url: e.target.value })}
                    />
                  </div>
                ))}
              </div>
            </>
          )}
          {tab === 5 && (
            <div className="lp-box">
              <h3>Мои комплекты</h3>
              <div className="lp-row">
                <input
                  placeholder="Название"
                  maxLength={42}
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                />
                <button
                  disabled={!name.trim() || sets.some((s) => s.name === name.trim())}
                  onClick={() => {
                    collect({ sets: [{ name: name.trim(), value: outfit(p) }, ...sets] });
                    rename('');
                  }}
                >
                  Сохранить
                </button>
              </div>
              {sets.map((s) => (
                <div key={s.name} className="lp-row">
                  <button onClick={() => patch(s.value)}>{s.name}</button>
                  <button
                    aria-label="Удалить комплект"
                    onClick={() => collect({ sets: sets.filter((v) => v !== s) })}
                  >
                    <Trash size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {error && <p role="alert">{error}</p>}
        </div>
      </div>
      <dialog className="lp-large" aria-label="Предпросмотр" ref={large}>
        <ProfileCard profile={p} key={replay} />
        <button onClick={() => large.current?.close()}>Закрыть</button>
      </dialog>
      {kind && <Picker kind={kind} p={p} select={select} close={() => open(undefined)} collect={collect} />}
    </div>
  );
}
