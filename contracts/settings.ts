import type { Role } from './session';

/**
 * Site-wide switches the super admin sets in Dashboard › Settings. They decide what visitors may
 * do, so the browser receives them with the rest of the site configuration, and the server checks
 * them again on every request.
 */

/**
 * Who may take a whole album away as one archive. Staff always may; this widens it.
 * `friends` means the people who know the shared passcode, so it has no effect when the friends
 * area is switched off (`FRIENDS_ENABLED=false`).
 */
export const DOWNLOAD_AUDIENCES = ['staff', 'friends', 'everyone'] as const;
export type DownloadAudience = (typeof DOWNLOAD_AUDIENCES)[number];

/**
 * Who may send photos and videos in for an admin to look at. `off` hides the page altogether.
 * Nothing sent this way is ever shown to anyone until an admin has approved it.
 */
export const CONTRIBUTOR_AUDIENCES = ['off', 'friends', 'everyone'] as const;
export type ContributorAudience = (typeof CONTRIBUTOR_AUDIENCES)[number];

/** A type and not an interface, so a form can hold it as its values. */
export type SiteSettingsDto = {
  albumDownloads: DownloadAudience;
  contributions: ContributorAudience;
};

/** What a new installation starts with: downloads for staff only, nothing sent in from outside. */
export const DEFAULT_SITE_SETTINGS: SiteSettingsDto = {
  albumDownloads: 'staff',
  contributions: 'off',
};

/**
 * Whether this role may ask for a whole album as one archive. The server checks it again on every
 * request; the browser uses the same function to decide whether to offer the button at all.
 */
export function mayDownloadAlbums(role: Role, audience: DownloadAudience): boolean {
  if (audience === 'everyone') return true;
  if (audience === 'friends') return role !== 'guest';
  return role === 'admin' || role === 'superadmin';
}

/** Whether this role may send photos in for an admin to look at. */
export function mayContribute(role: Role, audience: ContributorAudience): boolean {
  if (audience === 'off') return false;
  return audience === 'everyone' || role !== 'guest';
}

export function isDownloadAudience(value: unknown): value is DownloadAudience {
  return typeof value === 'string' && (DOWNLOAD_AUDIENCES as readonly string[]).includes(value);
}

export function isContributorAudience(value: unknown): value is ContributorAudience {
  return typeof value === 'string' && (CONTRIBUTOR_AUDIENCES as readonly string[]).includes(value);
}
