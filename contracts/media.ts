export type Visibility = 'public' | 'private';
export type MediaKind = 'photo' | 'video';
export type VariantName = 'thumb' | 'medium' | 'large';
export type VideoStatus = 'processing' | 'ready' | 'failed';

/**
 * Where the date of an item came from, so staff can find the ones that need a real date:
 * `exif` the camera wrote it, `name` the file name carried it, `file` the file's last-modified time,
 * `none` nothing was found and the upload time was used, `manual` an admin set it by hand.
 */
export const TAKEN_AT_SOURCES = ['exif', 'name', 'file', 'none', 'manual'] as const;
export type TakenAtSource = (typeof TAKEN_AT_SOURCES)[number];

/** Largest move the date editor accepts, in seconds (about fifty years either way). */
export const MAX_DATE_SHIFT_SECONDS = 1_576_800_000;

/** Nothing in an archive of photographs is older than this, and nothing was taken tomorrow. */
export const FIRST_PLAUSIBLE_YEAR = 1990;
const DAY_MS = 86_400_000;

/**
 * Whether an ISO timestamp is a moment a photo could really have been taken: a day that exists,
 * not before 1990 and not in the future. Used by the schemas and when dates are moved in bulk.
 */
export function isBelievableMoment(iso: string): boolean {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return false;
  const date = new Date(time);
  // 31 February would roll over into March: the day must stay the same.
  return (
    date.toISOString().slice(0, 10) === iso.slice(0, 10) &&
    date.getUTCFullYear() >= FIRST_PLAUSIBLE_YEAR &&
    time <= Date.now() + DAY_MS
  );
}

/** Largest gap between two items when dates are spread, in seconds (a week). */
export const MAX_DATE_GAP_SECONDS = 604_800;

/**
 * How to change when items were taken.
 * `set` gives every item the same moment; `shift` moves each item by the same amount and so keeps
 * their order and spacing; `spread` lays them out from one moment, oldest first, with a fixed gap.
 */
export type DateChange =
  | { mode: 'set'; at: string }
  | { mode: 'shift'; seconds: number }
  | { mode: 'spread'; from: string; gapSeconds: number };

export interface MediaVariantDto {
  url: string;
  /** Real pixel width of the file (used for srcset). */
  width: number;
}

export interface VideoDto {
  /** Browser-friendly MP4. Null until the server has finished converting the upload. */
  url: string | null;
  /** Length in seconds (0 when unknown). */
  duration: number;
  status: VideoStatus;
  /** Conversion progress from 0 to 1 while processing. Only sent to staff. */
  progress: number | null;
  /** Why the conversion failed. Only sent to staff. */
  error: string | null;
}

/**
 * Set on something a visitor sent in. It stays out of every list and every page until a member of
 * staff approves it. Only staff ever receive it.
 */
export interface ReviewDto {
  /** When it arrived. */
  at: string;
  /** The name the sender typed, if they typed one. */
  from: string | null;
  /** A note from the sender. */
  note: string | null;
  /** The event the sender meant it for, if they chose one. */
  event: { id: string; title: string } | null;
}

/** Who removed an item and when. Only the super admin ever receives it. */
export interface DeletionDto {
  at: string;
  /** Username of the admin who deleted it. */
  by: string;
}

export interface MediaDto {
  id: string;
  kind: MediaKind;
  name: string;
  width: number;
  height: number;
  /** ISO timestamp of when the photo or video was taken. */
  takenAt: string;
  /** Where that date came from. Only sent to staff; null for items stored before it was recorded. */
  takenAtSource: TakenAtSource | null;
  visibility: Visibility;
  event: { slug: string; title: string } | null;
  /** Tiny base64 WebP shown while the real image loads. */
  placeholder: string;
  /** Resized WebP images. For videos these are made from a frame of the video. */
  variants: Record<VariantName, MediaVariantDto>;
  video: VideoDto | null;
  /** Link to the untouched original. Only sent to staff. */
  originalUrl: string | null;
  /** Set on items an admin deleted (shown to the super admin in "Deleted"). */
  deletion: DeletionDto | null;
  /** Set on items a visitor sent in that are still waiting for staff. Only sent to staff. */
  review: ReviewDto | null;
}

export interface MediaPageDto {
  items: MediaDto[];
  nextCursor: string | null;
  total: number;
}

/** Filters accepted by the gallery. `event` is an event slug. */
export interface MediaFilters {
  event?: string;
  year?: number;
  visibility?: Visibility;
  kind?: MediaKind;
  /** Super admin only: list the items admins deleted instead of the library. */
  deleted?: boolean;
  /** With `deleted`: only items deleted by this user id. */
  deletedBy?: string;
  /** Staff only: only items that reached the archive without a date of their own. */
  needsDate?: boolean;
  /** Staff only: list what visitors sent in and nothing else. */
  pending?: boolean;
}

export interface LibrarySummaryDto {
  itemCount: number;
  photoCount: number;
  videoCount: number;
  publicCount: number;
  privateCount: number;
  years: number[];
  /** Total size of the originals. Only filled for staff. */
  totalBytes: number;
  /** Items admins deleted that wait for the super admin. Only filled for the super admin. */
  deletedCount: number;
  /** Items that arrived without a date of their own. Only filled for staff. */
  needsDateCount: number;
  /** What visitors sent in and staff have not looked at yet. Only filled for staff. */
  pendingCount: number;
}

export interface BulkMediaPatch {
  visibility?: Visibility;
  eventId?: string | null;
  /** Sets, moves or spreads when the items were taken. */
  date?: DateChange;
}

/** What staff decide when they accept what a visitor sent in. */
export interface ApproveInput {
  ids: string[];
  /** Who may see them from now on. Defaults to public. */
  visibility?: Visibility;
  /** The event they join. Left out keeps the one the sender chose; null takes them out of any. */
  eventId?: string | null;
}

/** The most a visitor may type about what they are sending. */
export const CONTRIBUTION_LIMITS = { from: 60, note: 300 } as const;
