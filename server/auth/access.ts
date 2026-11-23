import type { Visibility } from '@contracts/media';
import {
  mayContribute,
  mayDownloadAlbums,
  type ContributorAudience,
  type DownloadAudience,
} from '@contracts/settings';
import type { Viewer } from './viewer';

/** Admins and the super admin. */
export function isStaff(viewer: Viewer): boolean {
  return viewer.role === 'admin' || viewer.role === 'superadmin';
}

/** Everyone sees public items; private items need friends access. */
export function canSee(viewer: Viewer, visibility: Visibility): boolean {
  return visibility === 'public' || viewer.privateAccess;
}

/** Staff may upload, edit and delete the items they can see. */
export function canManage(viewer: Viewer, visibility: Visibility): boolean {
  return isStaff(viewer) && canSee(viewer, visibility);
}

/**
 * Whether a whole album may be taken away as one archive. Staff always may; the setting decides
 * how much further that goes. What ends up inside is filtered by `canSee` all the same, so a
 * visitor never receives a private item even when everyone may download.
 */
export function canDownloadAlbums(viewer: Viewer, audience: DownloadAudience): boolean {
  return mayDownloadAlbums(viewer.role, audience);
}

/** Whether this visitor may send photos in for an admin to look at. */
export function canContribute(viewer: Viewer, audience: ContributorAudience): boolean {
  return mayContribute(viewer.role, audience);
}
