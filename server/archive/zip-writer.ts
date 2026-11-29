import { createReadStream } from 'node:fs';
import zlib from 'node:zlib';

/**
 * Writes a ZIP archive piece by piece, so a download of a whole event never has to be built on
 * disk or held in memory first.
 *
 * Files are **stored, not compressed**: photos and videos are compressed already, so deflating
 * them costs a lot of processor time and saves almost nothing.
 *
 * Every entry carries its real size and checksum in its own header (no "data descriptors"), which
 * is what makes the archive open everywhere, including Windows Explorer and older tools. The price
 * is that each file is read twice: once for the checksum, once for the bytes. ZIP64 headers are
 * added only where a number no longer fits in four bytes, so an ordinary archive stays an ordinary
 * archive that even very old software can read.
 */

const LOCAL_SIG = 0x04034b50;
const CENTRAL_SIG = 0x02014b50;
const EOCD_SIG = 0x06054b50;
const ZIP64_EOCD_SIG = 0x06064b50;
const ZIP64_LOCATOR_SIG = 0x07064b50;
const ZIP64_EXTRA_ID = 0x0001;

const MAX_32 = 0xffffffff;
const MAX_16 = 0xffff;

/** 2.0 is enough for a stored file; 4.5 is the version that understands ZIP64. */
const NEEDS_PLAIN = 20;
const NEEDS_ZIP64 = 45;
/** Upper byte 3 says the archive was made on a Unix-like system. */
const MADE_BY_UNIX = 3 << 8;
/** A regular file, readable by everyone (0o100644), in the Unix part of the attributes. */
const UNIX_FILE_MODE = (0o100644 << 16) >>> 0;
/** Bit 11: the file name is UTF-8. */
const FLAG_UTF8 = 0x0800;

export interface ZipEntry {
  /** Path inside the archive, with `/` between folders. */
  name: string;
  /** The file to copy in. Left out when `data` carries the bytes instead. */
  path?: string;
  /** Its size in bytes, as the file system reports it. Taken from `data` when that is given. */
  size?: number;
  /** Bytes to write instead of reading a file, for something small the caller has just made. */
  data?: Buffer;
  /** The time stamp the entry gets. */
  modified: Date;
}

interface Placed {
  name: string;
  size: number;
  modified: Date;
  crc: number;
  offset: number;
}

/** CRC-32 as ZIP needs it. Node's own implementation is used when the version has it. */
const nativeCrc32 = (zlib as unknown as { crc32?: (data: Uint8Array, value?: number) => number }).crc32;

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let value = n;
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[n] = value;
  }
  return table;
})();

export function crc32(data: Uint8Array, previous = 0): number {
  if (nativeCrc32) return nativeCrc32(data, previous);
  let crc = ~previous;
  for (const byte of data) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ byte) & 0xff];
  return ~crc >>> 0;
}

/** Reads a file once to work out its checksum, in chunks, so size does not matter. */
async function checksumOf(path: string): Promise<number> {
  let crc = 0;
  for await (const chunk of createReadStream(path)) crc = crc32(chunk as Buffer, crc);
  return crc;
}

/** The size an entry promises: its own bytes, or what the file system said. */
const sizeOf = (entry: ZipEntry): number => entry.data?.length ?? entry.size ?? 0;

/** MS-DOS time and date, which is what a ZIP entry carries. Dates outside its range are clamped. */
export function dosDateTime(date: Date): { time: number; date: number } {
  const year = Math.min(Math.max(date.getUTCFullYear(), 1980), 2107);
  const time =
    (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | Math.floor(date.getUTCSeconds() / 2);
  const day = ((year - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate();
  return { time, date: day };
}

/**
 * A name a ZIP entry may carry: forward slashes only, nothing that climbs out of the archive,
 * no control characters, and never empty.
 */
export function safeEntryName(name: string): string {
  const cleaned = name
    .replace(/\\/g, '/')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .split('/')
    .filter((part) => part !== '' && part !== '.' && part !== '..')
    .join('/');
  return cleaned.slice(0, 180) || 'file';
}

/** Gives every entry a name of its own: "photo.jpg", then "photo (2).jpg". */
export function uniqueNames(names: readonly string[]): string[] {
  const taken = new Set<string>();
  return names.map((wanted) => {
    const safe = safeEntryName(wanted);
    if (!taken.has(safe)) {
      taken.add(safe);
      return safe;
    }
    const dot = safe.lastIndexOf('.');
    const stem = dot > 0 ? safe.slice(0, dot) : safe;
    const extension = dot > 0 ? safe.slice(dot) : '';
    for (let n = 2; ; n += 1) {
      const candidate = stem + ' (' + n + ')' + extension;
      if (!taken.has(candidate)) {
        taken.add(candidate);
        return candidate;
      }
    }
  });
}

function localHeader(entry: Placed): Buffer {
  const name = Buffer.from(entry.name, 'utf8');
  const zip64 = entry.size > MAX_32;
  const extra = zip64 ? Buffer.alloc(20) : Buffer.alloc(0);
  if (zip64) {
    extra.writeUInt16LE(ZIP64_EXTRA_ID, 0);
    extra.writeUInt16LE(16, 2);
    extra.writeBigUInt64LE(BigInt(entry.size), 4);
    extra.writeBigUInt64LE(BigInt(entry.size), 12);
  }
  const header = Buffer.alloc(30);
  const { time, date } = dosDateTime(entry.modified);
  header.writeUInt32LE(LOCAL_SIG, 0);
  header.writeUInt16LE(zip64 ? NEEDS_ZIP64 : NEEDS_PLAIN, 4);
  header.writeUInt16LE(FLAG_UTF8, 6);
  header.writeUInt16LE(0, 8); // stored
  header.writeUInt16LE(time, 10);
  header.writeUInt16LE(date, 12);
  header.writeUInt32LE(entry.crc, 14);
  header.writeUInt32LE(zip64 ? MAX_32 : entry.size, 18);
  header.writeUInt32LE(zip64 ? MAX_32 : entry.size, 22);
  header.writeUInt16LE(name.length, 26);
  header.writeUInt16LE(extra.length, 28);
  return Buffer.concat([header, name, extra]);
}

function centralEntry(entry: Placed): Buffer {
  const name = Buffer.from(entry.name, 'utf8');
  const bigSize = entry.size > MAX_32;
  const bigOffset = entry.offset > MAX_32;
  const zip64 = bigSize || bigOffset;
  // Only the numbers that no longer fit go into the ZIP64 field, in the order the format expects.
  const values: bigint[] = [];
  if (bigSize) values.push(BigInt(entry.size), BigInt(entry.size));
  if (bigOffset) values.push(BigInt(entry.offset));
  const extra = zip64 ? Buffer.alloc(4 + values.length * 8) : Buffer.alloc(0);
  if (zip64) {
    extra.writeUInt16LE(ZIP64_EXTRA_ID, 0);
    extra.writeUInt16LE(values.length * 8, 2);
    values.forEach((value, index) => extra.writeBigUInt64LE(value, 4 + index * 8));
  }
  const header = Buffer.alloc(46);
  const { time, date } = dosDateTime(entry.modified);
  header.writeUInt32LE(CENTRAL_SIG, 0);
  header.writeUInt16LE(MADE_BY_UNIX | (zip64 ? NEEDS_ZIP64 : NEEDS_PLAIN), 4);
  header.writeUInt16LE(zip64 ? NEEDS_ZIP64 : NEEDS_PLAIN, 6);
  header.writeUInt16LE(FLAG_UTF8, 8);
  header.writeUInt16LE(0, 10); // stored
  header.writeUInt16LE(time, 12);
  header.writeUInt16LE(date, 14);
  header.writeUInt32LE(entry.crc, 16);
  header.writeUInt32LE(bigSize ? MAX_32 : entry.size, 20);
  header.writeUInt32LE(bigSize ? MAX_32 : entry.size, 24);
  header.writeUInt16LE(name.length, 28);
  header.writeUInt16LE(extra.length, 30);
  header.writeUInt16LE(0, 32); // no comment
  header.writeUInt16LE(0, 34); // first disk
  header.writeUInt16LE(0, 36); // no internal attributes
  header.writeUInt32LE(UNIX_FILE_MODE, 38);
  header.writeUInt32LE(bigOffset ? MAX_32 : entry.offset, 42);
  return Buffer.concat([header, name, extra]);
}

function endRecords(entries: readonly Placed[], directoryStart: number, directorySize: number): Buffer {
  const count = entries.length;
  const needsZip64 = count > MAX_16 || directoryStart > MAX_32 || directorySize > MAX_32;
  const parts: Buffer[] = [];

  if (needsZip64) {
    const record = Buffer.alloc(56);
    record.writeUInt32LE(ZIP64_EOCD_SIG, 0);
    record.writeBigUInt64LE(44n, 4); // the size of what follows in this record
    record.writeUInt16LE(MADE_BY_UNIX | NEEDS_ZIP64, 12);
    record.writeUInt16LE(NEEDS_ZIP64, 14);
    record.writeUInt32LE(0, 16);
    record.writeUInt32LE(0, 20);
    record.writeBigUInt64LE(BigInt(count), 24);
    record.writeBigUInt64LE(BigInt(count), 32);
    record.writeBigUInt64LE(BigInt(directorySize), 40);
    record.writeBigUInt64LE(BigInt(directoryStart), 48);

    const locator = Buffer.alloc(20);
    locator.writeUInt32LE(ZIP64_LOCATOR_SIG, 0);
    locator.writeUInt32LE(0, 4);
    locator.writeBigUInt64LE(BigInt(directoryStart + directorySize), 8);
    locator.writeUInt32LE(1, 16);
    parts.push(record, locator);
  }

  const end = Buffer.alloc(22);
  end.writeUInt32LE(EOCD_SIG, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(Math.min(count, MAX_16), 8);
  end.writeUInt16LE(Math.min(count, MAX_16), 10);
  end.writeUInt32LE(Math.min(directorySize, MAX_32), 12);
  end.writeUInt32LE(Math.min(directoryStart, MAX_32), 16);
  end.writeUInt16LE(0, 20);
  parts.push(end);
  return Buffer.concat(parts);
}

/**
 * The bytes of the archive, in order. Entries whose file has gone missing or changed size since it
 * was listed are left out rather than breaking the archive; `onSkipped` is told about each one.
 */
export async function* zipChunks(
  entries: AsyncIterable<ZipEntry> | Iterable<ZipEntry>,
  onSkipped?: (entry: ZipEntry, reason: unknown) => void,
): AsyncGenerator<Buffer> {
  const placed: Placed[] = [];
  let offset = 0;

  for await (const entry of entries) {
    const size = sizeOf(entry);
    let crc: number;
    try {
      crc = entry.data ? crc32(entry.data) : await checksumOf(entry.path ?? '');
    } catch (error) {
      onSkipped?.(entry, error);
      continue;
    }
    const record: Placed = { name: entry.name, size, modified: entry.modified, crc, offset };
    const header = localHeader(record);
    yield header;
    offset += header.length;

    let written = 0;
    if (entry.data) {
      yield entry.data;
      written = size;
    } else {
      try {
        for await (const chunk of createReadStream(entry.path ?? '')) {
          const bytes = chunk as Buffer;
          written += bytes.length;
          // The header already promised a size; anything beyond it would make the archive unreadable.
          if (written > size) {
            yield bytes.subarray(0, bytes.length - (written - size));
            written = size;
            break;
          }
          yield bytes;
        }
      } catch (error) {
        onSkipped?.(entry, error);
      }
    }
    // A file that shrank is padded, because its header has been sent and cannot be taken back.
    if (written < size) yield Buffer.alloc(size - written);
    offset += size;
    placed.push(record);
  }

  const directoryStart = offset;
  let directorySize = 0;
  for (const entry of placed) {
    const central = centralEntry(entry);
    directorySize += central.length;
    yield central;
  }
  yield endRecords(placed, directoryStart, directorySize);
}
