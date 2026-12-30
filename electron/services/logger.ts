import { appendFileSync, existsSync, mkdirSync, renameSync, statSync } from 'node:fs';
import path from 'node:path';
import { projectRoot, stateDir } from './paths.js';

type Level = 'INFO' | 'WARN' | 'ERROR' | 'DEBUG';

function resolveLogPath(): string {
  if (process.env.VIBECLOUD_LOG_PATH) return path.resolve(process.env.VIBECLOUD_LOG_PATH);
  if (process.env.VIBECLOUD_LOG_ROOT) return path.join(process.env.VIBECLOUD_LOG_ROOT, 'app-debug.log');
  // В Electron пишем в userData, в автотесте (обычный Node) — в корень проекта.
  return process.env.VIBECLOUD_TEST
    ? path.join(projectRoot(), 'app-debug.log')
    : path.join(stateDir(), 'app-debug.log');
}

let logPath = resolveLogPath();
let rotateChecked = 0;

function compact(value: unknown): string {
  if (value === undefined) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function write(level: Level, tag: string, message: string, meta?: unknown): void {
  const line = `[${new Date().toISOString()}] [${level}] [${tag}] ${message}${meta !== undefined ? ` ${compact(meta)}` : ''}\n`;
  const now = Date.now();
  if (now - rotateChecked > 5000) {
    rotateChecked = now;
    try {
      if (existsSync(logPath) && statSync(logPath).size > 2 * 1024 * 1024) {
        renameSync(logPath, `${logPath}.1`);
      }
    } catch {
      /* ignore */
    }
  }
  try {
    mkdirSync(path.dirname(logPath), { recursive: true });
    appendFileSync(logPath, line, 'utf8');
  } catch {
    /* консоль всё равно покажет ошибку */
  }
  const consoleMethod = level === 'ERROR' ? console.error : level === 'WARN' ? console.warn : console.log;
  consoleMethod(line.trimEnd());
}

export const logger = {
  get file(): string {
    return logPath;
  },
  info: (tag: string, message: string, meta?: unknown) => write('INFO', tag, message, meta),
  warn: (tag: string, message: string, meta?: unknown) => write('WARN', tag, message, meta),
  error: (tag: string, message: string, meta?: unknown) => write('ERROR', tag, message, meta),
  debug: (tag: string, message: string, meta?: unknown) => write('DEBUG', tag, message, meta),
  setPath: (file: string) => {
    logPath = path.resolve(file);
  },
};
