import { randomBytes } from 'node:crypto';
import {
  BACKUP_LIMITS,
  DEFAULT_BACKUP_SETTINGS,
  type BackupRunDto,
  type BackupSettingsDto,
} from '@contracts/backup';
import type { HeroStyle } from '@contracts/branding';
import {
  DEFAULT_SITE_SETTINGS,
  isContributorAudience,
  isDownloadAudience,
  type SiteSettingsDto,
} from '@contracts/settings';
import type { PasscodeStatusDto } from '@contracts/user';
import { hashPassword, verifyPassword } from '@server/auth/password';
import { sessionSecretFromEnv } from '@server/config';
import { JsonFile } from '@server/lib/json-file';
import { singleton } from '@server/lib/singleton';
import { settingsFile } from '@server/storage/paths';

/** Branding chosen in the dashboard; unset fields fall back to SITE_* variables and the defaults. */
export interface BrandingRecord {
  name?: string;
  organization?: string;
  tagline?: string;
  description?: string;
  heroStyle?: HeroStyle;
  /** Brand colours as `#rrggbb`; unset keeps the BRAND_* variables or the built-in colours. */
  primaryColor?: string;
  secondaryColor?: string;
  /** Set while an uploaded logo exists (also busts browser caches). */
  logoUpdatedAt?: string | null;
}

/** What is stored in settings.json. */
interface SettingsRecord {
  sessionSecret?: string;
  friendsPasscodeHash?: string;
  friendsPasscodeUpdatedAt?: string | null;
  branding?: BrandingRecord;
  /** The site-wide switches. Missing or unknown values fall back to the defaults. */
  site?: Partial<SiteSettingsDto>;
  /** How backups are made, and how the last one went. */
  backup?: Partial<BackupSettingsDto>;
  lastBackup?: BackupRunDto;
}

export interface Settings {
  /** Signs the session cookies. */
  sessionSecret: string;
  /** Null until the first setup has chosen a passcode. */
  friendsPasscodeHash: string | null;
  /** Null while the passcode is one the current team did not choose (kept from an older version). */
  friendsPasscodeUpdatedAt: string | null;
}

const store = singleton(
  'settings-store',
  () => new JsonFile<SettingsRecord>(settingsFile, () => ({}), 0o600),
);

function complete(record: SettingsRecord): Settings | null {
  if (!record.sessionSecret) return null;
  return {
    sessionSecret: sessionSecretFromEnv() ?? record.sessionSecret,
    friendsPasscodeHash: record.friendsPasscodeHash ?? null,
    friendsPasscodeUpdatedAt: record.friendsPasscodeUpdatedAt ?? null,
  };
}

/** Current settings. The random session secret is created and saved on the first call. */
export async function getSettings(): Promise<Settings> {
  const current = complete(await store.read());
  if (current) return current;
  const saved = await store.update((draft) => {
    draft.sessionSecret ??= randomBytes(32).toString('hex');
    return complete(draft);
  });
  if (!saved) throw new Error('Settings could not be initialised.');
  return saved;
}

/** False while no passcode has been set, so nobody can unlock before the setup. */
export async function verifyFriendsPasscode(passcode: string): Promise<boolean> {
  const { friendsPasscodeHash } = await getSettings();
  return friendsPasscodeHash !== null && verifyPassword(passcode, friendsPasscodeHash);
}

/** Replaces the friends passcode. Every friend session ends, because it was bound to the old one. */
export async function setFriendsPasscode(passcode: string): Promise<PasscodeStatusDto> {
  await getSettings();
  const hash = await hashPassword(passcode);
  const updatedAt = new Date().toISOString();
  await store.update((draft) => {
    draft.friendsPasscodeHash = hash;
    draft.friendsPasscodeUpdatedAt = updatedAt;
  });
  return { updatedAt };
}

export async function getPasscodeStatus(): Promise<PasscodeStatusDto> {
  return { updatedAt: (await getSettings()).friendsPasscodeUpdatedAt };
}

/**
 * The site-wide switches, with anything missing or no longer known replaced by its default, so an
 * older or hand-edited settings file can never widen access by accident.
 */
export async function getSiteSettings(): Promise<SiteSettingsDto> {
  const stored = (await store.read()).site ?? {};
  return {
    albumDownloads: isDownloadAudience(stored.albumDownloads)
      ? stored.albumDownloads
      : DEFAULT_SITE_SETTINGS.albumDownloads,
    contributions: isContributorAudience(stored.contributions)
      ? stored.contributions
      : DEFAULT_SITE_SETTINGS.contributions,
  };
}

/** Replaces the site-wide switches and returns what is now in force. */
export async function setSiteSettings(next: SiteSettingsDto): Promise<SiteSettingsDto> {
  await getSettings();
  await store.update((draft) => {
    draft.site = { albumDownloads: next.albumDownloads, contributions: next.contributions };
  });
  return getSiteSettings();
}

/** Keeps a number inside its limits, whatever a hand-edited settings file says. */
const clamp = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(Math.max(Math.round(value), min), max)
    : fallback;

/** How backups are made, with anything missing or out of range replaced by its default. */
export async function getBackupSettings(): Promise<BackupSettingsDto> {
  const stored = (await store.read()).backup ?? {};
  return {
    enabled: stored.enabled === true,
    everyHours: clamp(
      stored.everyHours,
      BACKUP_LIMITS.everyHours.min,
      BACKUP_LIMITS.everyHours.max,
      DEFAULT_BACKUP_SETTINGS.everyHours,
    ),
    keep: clamp(stored.keep, BACKUP_LIMITS.keep.min, BACKUP_LIMITS.keep.max, DEFAULT_BACKUP_SETTINGS.keep),
    includeMedia: stored.includeMedia === true,
  };
}

export async function setBackupSettings(next: BackupSettingsDto): Promise<BackupSettingsDto> {
  await getSettings();
  await store.update((draft) => {
    draft.backup = {
      enabled: next.enabled,
      everyHours: next.everyHours,
      keep: next.keep,
      includeMedia: next.includeMedia,
    };
  });
  return getBackupSettings();
}

/** How the last backup went, kept so the dashboard can say so without reading the folder. */
export async function getLastBackupRun(): Promise<BackupRunDto | null> {
  return (await store.read()).lastBackup ?? null;
}

export async function recordBackupRun(run: BackupRunDto): Promise<void> {
  await getSettings();
  await store.update((draft) => {
    draft.lastBackup = run;
  });
}

export async function getBrandingRecord(): Promise<BrandingRecord> {
  return (await store.read()).branding ?? {};
}

/** Changes the stored branding; returns the new record. */
export async function updateBrandingRecord(
  change: (branding: BrandingRecord) => void,
): Promise<BrandingRecord> {
  await getSettings();
  return store.update((draft) => {
    const branding = { ...(draft.branding ?? {}) };
    change(branding);
    draft.branding = branding;
    return branding;
  });
}
