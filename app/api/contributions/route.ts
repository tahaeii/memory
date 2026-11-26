import { createWriteStream, promises as fs } from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import type { NextRequest } from 'next/server';
import { t } from '@i18n';
import { contributionLimiter } from '@server/auth/limiter';
import { maxContributionBytes } from '@server/config';
import { assertSameOrigin, clientIp, handle, json, parseWith, viewerOf } from '@server/http/api';
import { HttpError } from '@server/lib/errors';
import { ensureDir } from '@server/lib/fs';
import { newId } from '@server/lib/ids';
import { contributionQuerySchema } from '@server/media/media.schemas';
import { assertCanContribute, ingestMedia } from '@server/media/media.service';
import { tmpRoot } from '@server/storage/paths';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Stops the upload with 413 as soon as it passes the limit, instead of writing the whole file first. */
function sizeLimit(maxBytes: number): Transform {
  let seen = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      seen += chunk.length;
      callback(
        seen > maxBytes
          ? new HttpError(413, t('errors.contributions.tooLarge', { limit: Math.round(maxBytes / 1048576) }))
          : null,
        chunk,
      );
    },
  });
}

/**
 * One photo or video sent in by a visitor, as the raw request body. It is processed exactly like a
 * staff upload — the type is read from the file's content, metadata including GPS is stripped — but
 * it is stored marked for review, kept private, and appears in no list and on no page until a
 * member of staff accepts it in Dashboard › Review.
 *
 * Who may do this is a setting. On top of it: a size limit of its own, a limit per address per
 * hour, and a cap on how much may be waiting at once.
 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req);
    const viewer = await viewerOf(req);
    await assertCanContribute(viewer);

    const address = clientIp(req);
    if (contributionLimiter.isBlocked(address)) throw new HttpError(429, t('errors.contributions.tooMany'));

    const query = parseWith(contributionQuerySchema, Object.fromEntries(req.nextUrl.searchParams));
    const limit = maxContributionBytes();
    if (Number(req.headers.get('content-length')) > limit)
      throw new HttpError(413, t('errors.contributions.tooLarge', { limit: Math.round(limit / 1048576) }));
    if (!req.body) throw new HttpError(400, t('errors.media.noFile'));

    await ensureDir(tmpRoot());
    const tmpPath = path.join(tmpRoot(), newId() + '.upload');
    try {
      await pipeline(
        Readable.fromWeb(req.body as unknown as NodeReadableStream),
        sizeLimit(limit),
        createWriteStream(tmpPath),
      );
      const item = await ingestMedia(
        {
          tmpPath,
          name: query.name,
          // Private until staff decide otherwise, so a mistake anywhere cannot publish it.
          visibility: 'private',
          eventId: null,
          takenAtHint: query.takenAt === undefined ? null : new Date(query.takenAt),
          review: {
            at: new Date().toISOString(),
            from: query.from?.trim() || null,
            note: query.note?.trim() || null,
            eventId: query.eventId ?? null,
          },
        },
        viewer,
      );
      contributionLimiter.record(address);
      // The sender is told the file arrived and nothing else: the item itself is not theirs to see.
      return json({ id: item.id, kind: item.kind }, 201);
    } finally {
      await fs.rm(tmpPath, { force: true });
    }
  });
}
