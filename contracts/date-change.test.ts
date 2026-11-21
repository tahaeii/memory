import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planDateChange, type DatedItem } from './date-change';

const items = (...moments: string[]): DatedItem[] =>
  moments.map((takenAt, index) => ({ id: 'id' + index, takenAt }));

test('gives every item the same moment', () => {
  const dates = planDateChange(items('2026-05-09T09:00:00.000Z', '2026-05-09T11:30:00.000Z'), {
    mode: 'set',
    at: '2026-03-01T08:15:00.000Z',
  });
  assert.deepEqual(
    [...(dates ?? [])],
    [
      ['id0', '2026-03-01T08:15:00.000Z'],
      ['id1', '2026-03-01T08:15:00.000Z'],
    ],
  );
});

test('moving keeps the order and the gaps', () => {
  const dates = planDateChange(items('2026-05-09T09:00:00.000Z', '2026-05-09T11:30:00.000Z'), {
    mode: 'shift',
    seconds: -3600,
  });
  assert.equal(dates?.get('id0'), '2026-05-09T08:00:00.000Z');
  assert.equal(dates?.get('id1'), '2026-05-09T10:30:00.000Z');
});

test('moving forward works the same way', () => {
  const dates = planDateChange(items('2026-05-09T09:00:00.000Z'), { mode: 'shift', seconds: 86_400 });
  assert.equal(dates?.get('id0'), '2026-05-10T09:00:00.000Z');
});

test('spreading starts at the given moment and keeps the oldest first', () => {
  // Deliberately out of order: the newest item is listed first.
  const dates = planDateChange(
    items('2026-05-09T11:30:00.000Z', '2026-05-09T09:00:00.000Z', '2026-05-09T10:00:00.000Z'),
    { mode: 'spread', from: '2026-01-02T07:00:00.000Z', gapSeconds: 60 },
  );
  assert.equal(dates?.get('id1'), '2026-01-02T07:00:00.000Z');
  assert.equal(dates?.get('id2'), '2026-01-02T07:01:00.000Z');
  assert.equal(dates?.get('id0'), '2026-01-02T07:02:00.000Z');
});

test('items with the same date keep a stable order when spread', () => {
  const same = '2026-05-09T09:00:00.000Z';
  const first = planDateChange(items(same, same, same), {
    mode: 'spread',
    from: '2026-01-02T07:00:00.000Z',
    gapSeconds: 1,
  });
  const again = planDateChange(items(same, same, same), {
    mode: 'spread',
    from: '2026-01-02T07:00:00.000Z',
    gapSeconds: 1,
  });
  assert.deepEqual([...(first ?? [])], [...(again ?? [])]);
});

test('refuses a move that would land before photography', () => {
  assert.equal(
    planDateChange(items('2026-05-09T09:00:00.000Z'), { mode: 'shift', seconds: -1_500_000_000 }),
    null,
  );
});

test('refuses a move that would land in the future', () => {
  assert.equal(
    planDateChange(items('2026-05-09T09:00:00.000Z'), { mode: 'shift', seconds: 1_500_000_000 }),
    null,
  );
});

test('refuses a spread whose last item would be in the future', () => {
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
  assert.equal(
    planDateChange(items(tomorrow, tomorrow), {
      mode: 'spread',
      from: new Date(Date.now() - 1000).toISOString(),
      gapSeconds: 604_800,
    }),
    null,
  );
});

test('changes nothing when there is nothing selected', () => {
  const dates = planDateChange([], { mode: 'shift', seconds: 60 });
  assert.equal(dates?.size, 0);
});
