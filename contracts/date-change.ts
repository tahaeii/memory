import { isBelievableMoment, type DateChange } from './media';

/** The little an item has to say for its date to be recomputed. */
export interface DatedItem {
  id: string;
  takenAt: string;
}

/** Oldest first, ties broken by id, so spreading gives the same result on every run. */
function oldestFirst(a: DatedItem, b: DatedItem): number {
  if (a.takenAt !== b.takenAt) return a.takenAt < b.takenAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

const moment = (ms: number): string => new Date(ms).toISOString();

/**
 * The new date for every item, by id.
 *
 * `set` gives them all the same moment. `shift` moves each one by the same number of seconds, so
 * their order and the gaps between them survive — this is what fixes a camera whose clock was wrong.
 * `spread` lays them out from one moment, oldest first, one gap apart, which gives a believable
 * order to a pile of files that carried no date at all.
 *
 * Returns null when any of the new dates would not be a moment a photo could have been taken, so
 * the caller can refuse the whole change instead of saving a half-moved selection.
 */
export function planDateChange(items: readonly DatedItem[], change: DateChange): Map<string, string> | null {
  const dates = new Map<string, string>();

  if (change.mode === 'set') {
    for (const item of items) dates.set(item.id, change.at);
  } else if (change.mode === 'shift') {
    const offset = change.seconds * 1000;
    for (const item of items) {
      const time = Date.parse(item.takenAt);
      if (Number.isNaN(time)) return null;
      dates.set(item.id, moment(time + offset));
    }
  } else {
    const start = Date.parse(change.from);
    const gap = change.gapSeconds * 1000;
    [...items].sort(oldestFirst).forEach((item, index) => {
      dates.set(item.id, moment(start + index * gap));
    });
  }

  for (const value of dates.values()) if (!isBelievableMoment(value)) return null;
  return dates;
}
