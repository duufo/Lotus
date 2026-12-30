import { musicFetch as fetch, downloaderArgs } from './network.js';
import { execFileSync, spawn } from 'node:child_process';
import { accessSync, constants, createWriteStream, existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { logger } from './logger.js';
import { projectRoot, resourcesDir, userDataDir } from './paths.js';

const TAG = 'YTDLP';
const DOWNLOAD_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe';

function binaryName(): string {
  return process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
}

function candidatePaths(): string[] {
  const name = binaryName();
  return [
    process.env.YTDLP_PATH ?? '',
    path.join(resourcesDir(), 'bin', name),
    // На случай, если бинарник когда-нибудь упакуют через asarUnpack вместо extraResources.
    path.join(resourcesDir(), 'app.asar.unpacked', 'bin', name),
    path.join(projectRoot(), 'bin', name),
    path.join(userDataDir(), 'bin', name),
  ].filter(Boolean);
}

function linuxDirs(): string[] {
  return [
    path.join(resourcesDir(), 'bin'),
    '/app/bin', '/usr/local/bin', '/usr/bin', '/bin',
    ...(process.env.PATH || '').split(':').filter(p => path.isAbsolute(p)),
  ];
}

function findBinary(): string | null {
  if (process.platform === 'linux') {
    const candidates = [process.env.YTDLP_PATH || '', ...linuxDirs().map(dir => path.join(dir,'yt-dlp'))];
    return candidates.find(file => {
      if (!path.isAbsolute(file) || /\.exe$/i.test(file)) return false;
      try {
        accessSync(file, constants.X_OK);
        return statSync(file).isFile();
      } catch { return false; }
    }) ?? null;
  }
  const local = candidatePaths().find((candidate) => existsSync(candidate));
  if (local) return local;

  try {
    const output = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['yt-dlp'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 3000,
    });
    const first = output.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
    return first ?? null;
  } catch {
    return null;
  }
}

/** Докачивает yt-dlp.exe в userData/bin, если бинарника нет рядом с приложением. */
async function ensureBinary(): Promise<string> {
  const existing = findBinary();
  if (existing) return existing;
  if (process.platform !== 'win32') {
    throw new Error('Установите yt-dlp и Deno или укажите полный путь к исполняемому yt-dlp в YTDLP_PATH');
  }

  const target = path.join(userDataDir(), 'bin', binaryName());
  mkdirSync(path.dirname(target), { recursive: true });
  logger.warn(TAG, `yt-dlp не найден, скачиваю в ${target}`);
  const response = await fetch(DOWNLOAD_URL, { redirect: 'follow', signal: AbortSignal.timeout(180000) });
  if (!response.ok || !response.body) throw new Error(`Не удалось скачать yt-dlp (HTTP ${response.status})`);
  await pipeline(Readable.fromWeb(response.body as any), createWriteStream(target));
  logger.info(TAG, 'yt-dlp скачан');
  return target;
}

export function ytDlpAvailable(): boolean {
  return findBinary() !== null;
}

/** Возвращает прямую ссылку на аудио YouTube через yt-dlp (без ключей и OAuth). */
export async function resolveAudio(query: string, quality: 'low' | 'medium' | 'high' = 'high', timeoutMs = 45000): Promise<string> {
  const binary = await ensureBinary();
  const route=await downloaderArgs();
  logger.info(TAG, `гибридный запрос: ${query} (качество: ${quality})`);

  const formatArgs = quality === 'low'
    ? ['-f', 'worstaudio/worst/bestaudio']
    : quality === 'medium'
      ? ['-f', 'bestaudio/best']
      : ['-f', 'bestaudio/best', '-S', 'abr'];

  return new Promise<string>((resolve, reject) => {
    const child = spawn(binary, [
      ...route,
      '--no-warnings',
      '--no-playlist',
      '--ignore-config',
      '--socket-timeout',
      '10',
      '--retries',
      '1',
      ...formatArgs,
      '-g',
      `ytsearch1:${query}`,
    ], {
      windowsHide: true,
      env: process.platform === 'linux' ? { ...process.env, PATH: linuxDirs().join(':') } : process.env,
    });

    let stdout = '';
    let stderr = '';
    let finished = false;

    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      child.kill();
      logger.error(TAG, `таймаут ${timeoutMs} мс для запроса «${query}»`);
      reject(new Error('yt-dlp не ответил вовремя (проверьте интернет)'));
    }, timeoutMs);

    child.stdout?.on('data', (chunk: Buffer) => { stdout += chunk.toString(); });
    child.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
    child.on('error', (error) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      logger.error(TAG, `не удалось запустить yt-dlp: ${error.message}`);
      reject(new Error(`Не удалось запустить yt-dlp: ${error.message}`));
    });
    child.on('close', (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      const url = stdout.split(/\r?\n/).map((line) => line.trim()).find((line) => /^https?:\/\//.test(line));
      if (code === 0 && url) {
        logger.info(TAG,'поток получен');
        return resolve(url);
      }
      const detail = stderr.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(-2).join(' ');
      logger.error(TAG, `yt-dlp завершился с кодом ${code}`, detail.slice(0, 400));
      reject(new Error(detail || `yt-dlp завершился с кодом ${code}`));
    });
  });
}
