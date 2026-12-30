import type { FontFamily } from './types';

export const APP_FONTS: Array<{ key: FontFamily; label: string; family: string; group: 'system' | 'modern' | 'serif' | 'mono' }> = [
  { key: 'inter', label: 'Inter', family: "'Inter', 'Noto Sans', 'DejaVu Sans', sans-serif", group: 'system' },
  { key: 'Verdana', label: 'Verdana', family: "'Verdana'", group: 'system' },
  { key: 'Tahoma', label: 'Tahoma', family: "'Tahoma'", group: 'system' },
  { key: 'Trebuchet MS', label: 'Trebuchet MS', family: "'Trebuchet MS'", group: 'modern' },
  { key: 'Georgia', label: 'Georgia', family: "'Georgia'", group: 'serif' },
  { key: 'Cambria', label: 'Cambria', family: "'Cambria'", group: 'serif' },
  { key: 'Consolas', label: 'Consolas', family: "'Consolas'", group: 'mono' },
  { key: 'Courier New', label: 'Courier New', family: "'Courier New'", group: 'mono' },
  { key: 'Calibri', label: 'Calibri', family: "'Calibri'", group: 'modern' },
  { key: 'Impact', label: 'Impact', family: "'Impact'", group: 'modern' },
  { key: 'arial', label: 'Arial', family: 'Arial', group: 'system' },
  { key: 'roboto', label: 'Roboto', family: "'Roboto'", group: 'modern' },
  { key: 'serif', label: 'Playfair Display', family: "'Playfair Display'", group: 'serif' },
  { key: 'mono', label: 'JetBrains Mono', family: "'JetBrains Mono'", group: 'mono' },
];

// Older profiles can still contain the former default or a removed font.
export function selectedFont(key: FontFamily, customFont: string) {
  if (key === 'custom' && customFont) return {key, family: "'LotusCustom'"};
  return APP_FONTS.find(font => font.key === key) ?? APP_FONTS[0]!;
}

export function customFace(data: string) {
  if (!/^data:font\/(ttf|otf|woff2?);base64,/i.test(data)) throw new Error('Неверный формат шрифта');
  return new FontFace('LotusCustom', 'url(' + JSON.stringify(data) + ')');
}
