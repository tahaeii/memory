import { canManage, canSee, isStaff } from '@server/auth/access';
import type { Viewer } from '@server/auth/viewer';
import type { MediaRecord } from './media.types';

/** Photos are ready at once; videos only after their conversion has finished. */
export function isPublished(record: MediaRecord): boolean {
  return record.kind === 'photo' || record.video?.status === 'ready';
}

/** True while an item is something a visitor sent in that staff have not accepted yet. */
export function isPending(record: MediaRecord): boolean {
  return record.review !== undefined;
}

/**
 * Items in the library. Deleted items and items still waiting for review are hidden from
 * everyone, whoever is looking: what a visitor sent in reaches no list and no page until it has
 * been accepted. Staff also see videos that are still converting (or failed), so they can follow
 * up on them.
 */
export function isVisibleTo(record: MediaRecord, viewer: Viewer): boolean {
  if (record.deleted || isPending(record)) return false;
  return canSee(viewer, record.visibility) && (isStaff(viewer) || isPublished(record));
}

/** Items admins deleted are only reachable by the super admin, who restores or removes them. */
export function canReviewDeleted(viewer: Viewer): boolean {
  return viewer.role === 'superadmin';
}

/** Any member of staff looks at what visitors sent in and accepts or refuses it. */
export function canReviewContributions(viewer: Viewer): boolean {
  return isStaff(viewer);
}

/**
 * Whether this viewer may change or remove an item. For an ordinary item that means being allowed
 * to see it and to manage its audience. An item a visitor sent in belongs to whoever reviews it:
 * any member of staff, even one without access to the private side, because it is not private
 * content but content nobody has decided about yet.
 */
export function canChange(record: MediaRecord, viewer: Viewer): boolean {
  if (record.deleted) return false;
  if (isPending(record)) return canReviewContributions(viewer);
  return isVisibleTo(record, viewer) && canManage(viewer, record.visibility);
}

/**
 * Whether the files of an item may be served to this viewer. It differs from `isVisibleTo` for
 * the two kinds of item that are in no list but still have to be looked at: what an admin deleted
 * (the super admin decides about it) and what a visitor sent in (staff review it).
 */
export function canSeeFilesOf(record: MediaRecord, viewer: Viewer): boolean {
  if (isPending(record)) return canReviewContributions(viewer);
  if (record.deleted) return canReviewDeleted(viewer);
  return isVisibleTo(record, viewer);
}

/**
 * True for items that arrived without a date of their own, so the upload time stands in for it.
 * Staff filter the library by this to find what the date editor should be pointed at. Items stored
 * before the source was recorded are left out: there is no way to tell what happened to them.
 */
export function needsDate(record: MediaRecord): boolean {
  return record.takenAtSource === 'none';
}
