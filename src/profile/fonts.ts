export const NICK_FONTS: Array<{ key: string; label: string }> = [
  { key: 'playfair', label: 'Playfair Display' },
  { key: 'mono', label: 'JetBrains Mono' },
  { key: 'roboto', label: 'Roboto' },
  { key: 'default', label: 'По умолчанию' },
  { key: 'caveat', label: 'Caveat' },
  { key: 'spray', label: 'Spray' },
  { key: 'beastly', label: 'Beastly' },
  { key: 'pixel', label: 'Pixel' },
  { key: 'retro', label: 'Retro' },
  { key: 'russo', label: 'Russo' },
  { key: 'monoton', label: 'Monoton' },
  { key: 'pacifico', label: 'Pacifico' },
  { key: 'orbitron', label: 'Orbitron' },
  { key: 'amatic', label: 'Amatic' },
  { key: 'lobster', label: 'Lobster' },
];

export const NICK_EFFECTS: Array<{ key: string; label: string }> = [
  { key: 'none', label: 'Без эффекта' },
  { key: 'gradient', label: 'Переливающийся' },
  { key: 'neon', label: 'Неон' },
  { key: 'cartoon', label: 'Мультфильм' },
  { key: 'highlight', label: 'Выделение' },
  { key: '3d', label: '3D' },
  { key: 'retro', label: 'Ретро' },
];

NICK_EFFECTS.push(
  ...[
    'holo Голограмма',
    'glitch Глитч',
    'fire Огонь',
    'ice Лёд',
    'metal Металл',
    'spark Искры',
    'wave Волна',
    'pulse Пульс',
  ].map((row) => {
    const [key, label] = row.split(' ');
    return { key, label };
  }),
);
