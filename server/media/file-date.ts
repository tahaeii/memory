/**
 * Dates that cameras, phones and screenshot tools write into file names, with or without a time:
 * IMG_20260509_092238190.jpg, PXL_20260509_092238190.jpg, 20260509_092238.jpg,
 * photo_2026-05-09_09-22-38.jpg (Telegram), signal-2026-05-09-09-22-38-123.jpg,
 * Screenshot from 2026-11-07 15-38-52.png, WhatsApp Image 2026-05-09 at 09.22.38.jpeg,
 * IMG-20260509-WA0012.jpg (date only).
 */
const NAME_DATE =
  /(?<!\d)((?:19|20)\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?!\d)(?:(?:[ _T-]|\s+at\s+)([01]\d|2[0-3])[-_.:]?([0-5]\d)[-_.:]?([0-5]\d))?/;

/** Photos have no time zone, so the time on the name is kept as written (read as UTC, like EXIF). */
const NOON = 12;

/** The date written in a file name, or null when there is none (or it is not a real date). */
export function dateFromName(name: string): Date | null {
  const match = NAME_DATE.exec(name);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  // Without a time the middle of the day keeps the date the same in every time zone.
  const [hour, minute, second] = match[4] ? match.slice(4, 7).map(Number) : [NOON, 0, 0];
  const date = new Date(Date.UTC(year, month, day, hour, minute, second));
  return date.getUTCMonth() === month && date.getUTCDate() === day ? date : null;
}
