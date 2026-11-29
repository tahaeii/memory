import path from 'node:path';
import { version } from '../package.json';

const MB = 1024 * 1024;

/** The version of the application, as it is written into a backup's manifest. */
export function appVersion(): string {
  return version;
}

function read(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function readPositive(name: string, fallback: number): number {
  const value = Number(read(name));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Absolute path of the folder that keeps every upload, the accounts and the settings.
 * In Docker, mount a volume here so nothing is lost when the container is replaced.
 */
export function dataDir(): string {
  // The comment tells the bundler not to trace this folder: it is data, not code.
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), read('DATA_DIR') ?? 'data');
}

/** Largest photo accepted, in bytes (MAX_UPLOAD_MB, default 100). */
export function maxPhotoBytes(): number {
  return readPositive('MAX_UPLOAD_MB', 100) * MB;
}

/** Largest video accepted, in bytes (MAX_VIDEO_UPLOAD_MB, default 2048). */
export function maxVideoBytes(): number {
  return readPositive('MAX_VIDEO_UPLOAD_MB', 2048) * MB;
}

/**
 * Most items one archive may hold (MAX_ARCHIVE_ITEMS, default 2000). It is a guard against a
 * single request asking the server to read the whole library twice, not a storage limit.
 */
export function maxArchiveItems(): number {
  return Math.floor(readPositive('MAX_ARCHIVE_ITEMS', 2000));
}

/**
 * Largest file a visitor may send in for review, in bytes (MAX_CONTRIBUTION_MB, default 200).
 * It is deliberately smaller than what staff may upload: this door is open to people who have
 * not signed in.
 */
export function maxContributionBytes(): number {
  return readPositive('MAX_CONTRIBUTION_MB', 200) * MB;
}

/**
 * How many items may wait for staff at the same time (MAX_PENDING_CONTRIBUTIONS, default 500).
 * Once the queue is this long, nothing more is taken in until staff have worked through it.
 */
export function maxPendingContributions(): number {
  return Math.floor(readPositive('MAX_PENDING_CONTRIBUTIONS', 500));
}

/**
 * How many files one address may send in per hour (CONTRIBUTIONS_PER_HOUR, default 60).
 * With TRUST_PROXY=false every client counts as one address, so the limit then applies to all.
 */
export function contributionsPerHour(): number {
  return Math.floor(readPositive('CONTRIBUTIONS_PER_HOUR', 60));
}

/**
 * Where backups are written (BACKUP_DIR). Without it they go to a folder inside DATA_DIR, which is
 * handy but offers no protection against losing that disk.
 */
export function backupDirFromEnv(): string | undefined {
  const value = read('BACKUP_DIR');
  return value ? path.resolve(/* turbopackIgnore: true */ process.cwd(), value) : undefined;
}

/** Optional fixed signing secret. Without it a random secret is created once and kept in settings.json. */
export function sessionSecretFromEnv(): string | undefined {
  const value = read('SESSION_SECRET');
  return value && value.length >= 32 ? value : undefined;
}

export type CookieSecureMode = 'auto' | 'always' | 'never';

export function cookieSecureMode(): CookieSecureMode {
  const value = read('COOKIE_SECURE')?.toLowerCase();
  return value === 'true' ? 'always' : value === 'false' ? 'never' : 'auto';
}

/** Optional paths to the ffmpeg / ffprobe binaries. By default the ones installed with npm are used. */
export function binaryPathFromEnv(name: 'ffmpeg' | 'ffprobe'): string | undefined {
  return read(name === 'ffmpeg' ? 'FFMPEG_PATH' : 'FFPROBE_PATH');
}

/** Whether X-Real-IP / X-Forwarded-For come from a trusted reverse proxy (TRUST_PROXY, default true). */
export function trustProxy(): boolean {
  return read('TRUST_PROXY')?.toLowerCase() !== 'false';
}

/**
 * Whether the friends area is offered (FRIENDS_ENABLED, default true): a shared passcode that lets
 * people who are not admins see private items. When false, private items are for admins only.
 */
export function friendsEnabled(): boolean {
  return read('FRIENDS_ENABLED')?.toLowerCase() !== 'false';
}
