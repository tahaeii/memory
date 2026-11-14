import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dateFromName } from './file-date';

const iso = (name: string): string | null => dateFromName(name)?.toISOString() ?? null;

test('reads the date and time of common camera and chat names', () => {
  assert.equal(iso('IMG_20260509_092238190_HDR.jpg'), '2026-05-09T09:22:38.000Z');
  assert.equal(iso('PXL_20260509_092238190.jpg'), '2026-05-09T09:22:38.000Z');
  assert.equal(iso('20260509_092238.jpg'), '2026-05-09T09:22:38.000Z');
  assert.equal(iso('photo_2026-05-09_09-22-38.jpg'), '2026-05-09T09:22:38.000Z');
  assert.equal(iso('video_2026-05-09_09-22-38.mp4'), '2026-05-09T09:22:38.000Z');
  assert.equal(iso('signal-2026-05-09-09-22-38-123.jpg'), '2026-05-09T09:22:38.000Z');
  assert.equal(iso('Screenshot from 2026-11-07 15-38-52.png'), '2026-11-07T15:38:52.000Z');
  assert.equal(iso('Screenshot_20260509-092238.png'), '2026-05-09T09:22:38.000Z');
  assert.equal(iso('WhatsApp Image 2026-05-09 at 09.22.38.jpeg'), '2026-05-09T09:22:38.000Z');
});

test('uses the middle of the day when the name has a date only', () => {
  assert.equal(iso('IMG-20260509-WA0012.jpg'), '2026-05-09T12:00:00.000Z');
  assert.equal(iso('2026-05-09.png'), '2026-05-09T12:00:00.000Z');
});

test('ignores names without a real date', () => {
  assert.equal(iso('sign-up.png'), null);
  assert.equal(iso('Group 1.png'), null);
  assert.equal(iso('1693428192345.jpg'), null);
  assert.equal(iso('IMG_20261340_092238.jpg'), null);
  assert.equal(iso('IMG_20260231_092238.jpg'), null);
  assert.equal(iso('photo_12345620260509.jpg'), null);
});
