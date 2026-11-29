import assert from 'node:assert/strict';
import { mkdtempSync, promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { crc32, dosDateTime, safeEntryName, uniqueNames, zipChunks, type ZipEntry } from './zip-writer';

const folder = mkdtempSync(path.join(os.tmpdir(), 'zip-writer-'));
after(() => fs.rm(folder, { recursive: true, force: true }));

const modified = new Date('2026-05-09T09:22:38.000Z');

interface FileEntry extends ZipEntry {
  path: string;
  size: number;
}

async function file(name: string, contents: Buffer | string): Promise<FileEntry> {
  const full = path.join(folder, name);
  const bytes = Buffer.isBuffer(contents) ? contents : Buffer.from(contents);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, bytes);
  return { name, path: full, size: bytes.length, modified };
}

async function build(entries: ZipEntry[], onSkipped?: (entry: ZipEntry) => void): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const chunk of zipChunks(entries, onSkipped)) parts.push(chunk);
  return Buffer.concat(parts);
}

/** Reads an archive back the way an unpacking tool does: from its end, through the directory. */
interface ReadEntry {
  name: string;
  crc: number;
  size: number;
  offset: number;
  contents: Buffer;
}

function readArchive(zip: Buffer): ReadEntry[] {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(end >= 0, 'the archive ends with an end-of-central-directory record');
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const entries: ReadEntry[] = [];
  for (let n = 0; n < count; n += 1) {
    assert.equal(zip.readUInt32LE(at), 0x02014b50, 'central directory entry ' + n);
    const crc = zip.readUInt32LE(at + 16);
    const size = zip.readUInt32LE(at + 24);
    const nameLength = zip.readUInt16LE(at + 28);
    const extraLength = zip.readUInt16LE(at + 30);
    const commentLength = zip.readUInt16LE(at + 32);
    const offset = zip.readUInt32LE(at + 42);
    const name = zip.subarray(at + 46, at + 46 + nameLength).toString('utf8');

    // Follow the offset to the local header and take the bytes that sit behind it.
    assert.equal(zip.readUInt32LE(offset), 0x04034b50, 'local header of ' + name);
    assert.equal(zip.readUInt32LE(offset + 14), crc, 'the two headers of ' + name + ' agree on the sum');
    assert.equal(zip.readUInt32LE(offset + 22), size, 'the two headers of ' + name + ' agree on the size');
    const localName = zip.readUInt16LE(offset + 26);
    const localExtra = zip.readUInt16LE(offset + 28);
    const dataAt = offset + 30 + localName + localExtra;
    entries.push({ name, crc, size, offset, contents: zip.subarray(dataAt, dataAt + size) });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

test('stores each file with its name, size, bytes and checksum', async () => {
  const entries = [
    await file('first.txt', 'the first file'),
    await file('holiday/second.bin', Buffer.from([0, 1, 2, 250, 255, 7])),
    await file('third.txt', ''),
  ];
  const read = readArchive(await build(entries));
  assert.deepEqual(
    read.map((entry) => entry.name),
    ['first.txt', 'holiday/second.bin', 'third.txt'],
  );
  for (const [index, entry] of read.entries()) {
    const source = await fs.readFile(entries[index].path);
    assert.equal(entry.size, source.length, entry.name + ' keeps its size');
    assert.deepEqual(entry.contents, source, entry.name + ' keeps its bytes');
    assert.equal(entry.crc, crc32(source), entry.name + ' keeps its checksum');
  }
});

test('an empty archive is still a readable archive', async () => {
  const zip = await build([]);
  assert.equal(zip.length, 22);
  assert.deepEqual(readArchive(zip), []);
});

test('a file that is no longer there is left out instead of breaking the archive', async () => {
  const good = await file('here.txt', 'here');
  const missing: ZipEntry = { name: 'gone.txt', path: path.join(folder, 'gone.txt'), size: 4, modified };
  const skipped: string[] = [];
  const read = readArchive(await build([missing, good], (entry) => skipped.push(entry.name)));
  assert.deepEqual(skipped, ['gone.txt']);
  assert.deepEqual(
    read.map((entry) => entry.name),
    ['here.txt'],
  );
  assert.equal(read[0].contents.toString(), 'here');
});

test('a file that shrank after it was listed still leaves a readable archive', async () => {
  const entry = await file('shrinking.txt', 'twelve bytes');
  await fs.writeFile(entry.path, 'short');
  const read = readArchive(await build([entry]));
  assert.equal(read.length, 1);
  assert.equal(read[0].size, 12);
  assert.equal(read[0].contents.subarray(0, 5).toString(), 'short');
});

test('the checksum matches the one zip itself computes', () => {
  // "123456789" has a well-known CRC-32.
  assert.equal(crc32(Buffer.from('123456789')).toString(16), 'cbf43926');
  assert.equal(crc32(Buffer.alloc(0)), 0);
  // Feeding it in two parts gives the same answer as feeding it in one.
  const whole = Buffer.from('a longer piece of text');
  assert.equal(crc32(whole), crc32(whole.subarray(8), crc32(whole.subarray(0, 8))));
});

test('writes the MS-DOS time and date a zip entry carries', () => {
  assert.deepEqual(dosDateTime(new Date('2026-05-09T09:22:38.000Z')), {
    time: (9 << 11) | (22 << 5) | 19,
    date: ((2026 - 1980) << 9) | (5 << 5) | 9,
  });
  // Nothing before 1980 can be written, so such a date is pulled up to it.
  assert.equal(dosDateTime(new Date('1970-01-01T00:00:00.000Z')).date >> 9, 0);
});

test('refuses a name that would climb out of the archive', () => {
  assert.equal(safeEntryName('../../etc/passwd'), 'etc/passwd');
  assert.equal(safeEntryName('C:\\photos\\a.jpg'), 'C:/photos/a.jpg');
  assert.equal(safeEntryName('/leading/slash.jpg'), 'leading/slash.jpg');
  assert.equal(safeEntryName('./././'), 'file');
  assert.equal(safeEntryName(''), 'file');
});

test('gives two files of the same name one name each', () => {
  assert.deepEqual(uniqueNames(['a.jpg', 'a.jpg', 'a.jpg', 'b.jpg']), [
    'a.jpg',
    'a (2).jpg',
    'a (3).jpg',
    'b.jpg',
  ]);
  assert.deepEqual(uniqueNames(['no-extension', 'no-extension']), ['no-extension', 'no-extension (2)']);
});
