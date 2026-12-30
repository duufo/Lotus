import { homedir } from 'node:os';
import path from 'node:path';

const defaults = { CONFIG: '.config', CACHE: '.cache', DATA: '.local/share', STATE: '.local/state' };

export function xdg(kind: keyof typeof defaults): string {
  const override = process.env[`XDG_${kind}_HOME`];
  const base = override && path.isAbsolute(override) ? override : path.join(homedir(), defaults[kind]);
  return path.join(base, 'lotuscloud');
}
