import type { MediaKind, TakenAtSource, VideoStatus, Visibility } from '@contracts/media';

export interface VideoInfo {
  /** Seconds; 0 when unknown. */
  duration: number;
  status: VideoStatus;
  /** Shown to staff when the conversion failed. */
  error: string | null;
}

/**
 * Set on something a visitor sent in. While it is there the item is in no list and on no page but
 * the review section, whoever is looking.
 */
export interface ReviewInfo {
  at: string;
  /** The name the sender typed. */
  from: string | null;
  note: string | null;
  /** The event the sender meant it for. Staff may change it when they accept the item. */
  eventId: string | null;
}

/** Set when an admin deletes an item: it is hidden, not removed, until the super admin decides. */
export interface DeletionInfo {
  at: string;
  userId: string | null;
  username: string;
}

/** What is stored in <item folder>/meta.json. */
export interface MediaRecord {
  id: string;
  kind: MediaKind;
  /** Original file name (sanitised). */
  name: string;
  /** Extension and type of the stored original. */
  ext: string;
  mime: string;
  /** Size of the original, in bytes. */
  bytes: number;
  /** Display size, with EXIF orientation / video rotation applied. */
  width: number;
  height: number;
  takenAt: string;
  /** Where `takenAt` came from. Missing on items stored before it was recorded. */
  takenAtSource?: TakenAtSource;
  createdAt: string;
  visibility: Visibility;
  eventId: string | null;
  placeholder: string;
  /** Only on videos. */
  video?: VideoInfo;
  /** Only on items an admin deleted. */
  deleted?: DeletionInfo;
  /** Only on items a visitor sent in that staff have not accepted yet. */
  review?: ReviewInfo;
}
