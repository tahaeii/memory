import { Readable } from 'node:stream';
import type { NextRequest } from 'next/server';
import { handle, parseWith, viewerOf } from '@server/http/api';
import { archiveChunks, planArchive } from '@server/archive/archive.service';
import { archiveQuerySchema } from '@server/media/media.schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Quotes the file name for Content-Disposition and repeats it UTF-8 encoded for every browser. */
function attachment(name: string): string {
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (character) => '%' + character.charCodeAt(0).toString(16).toUpperCase(),
  );
  return 'attachment; filename="' + name.replace(/[^\w.-]/g, '_') + "\"; filename*=UTF-8''" + encoded;
}

/**
 * One album, one year or one selection as a single ZIP file, written while it is sent so nothing
 * is built on disk first. Who may ask for it is a setting (Dashboard › Settings); what ends up
 * inside is filtered item by item by what this viewer is allowed to see.
 *
 * It answers a plain link, so the browser's own download manager handles it: a GET with no side
 * effects, which is why there is no same-origin guard here.
 */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const query = parseWith(archiveQuerySchema, Object.fromEntries(req.nextUrl.searchParams));
    const viewer = await viewerOf(req);
    const archive = await planArchive(
      {
        ids: query.ids,
        eventSlug: query.event,
        year: query.year,
        kind: query.kind,
        visibility: query.visibility,
      },
      viewer,
    );

    const body = Readable.toWeb(Readable.from(archiveChunks(archive))) as unknown as ReadableStream;
    return new Response(body, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': attachment(archive.fileName),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        // The size is known in advance, but it is sent as a hint only: the archive is written as it
        // goes, so a file that disappears halfway through must not break the download.
        'X-Archive-Items': String(archive.count),
        'X-Archive-Bytes': String(archive.bytes),
      },
    });
  });
}
