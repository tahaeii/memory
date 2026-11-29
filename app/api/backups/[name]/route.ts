import { createReadStream, promises as fs } from 'node:fs';
import { Readable } from 'node:stream';
import type { NextRequest } from 'next/server';
import { t } from '@i18n';
import { backupFilePath, removeBackup } from '@server/backup/backup.service';
import { handle, json, requireSuperAdmin } from '@server/http/api';
import { HttpError } from '@server/lib/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Hands one backup over for safe keeping somewhere else. The archive holds the password hashes,
 * the friends passcode and the cookie signing secret, so it is for the owner alone and is never
 * kept by a cache.
 */
export async function GET(req: NextRequest, context: { params: Promise<{ name: string }> }) {
  return handle(async () => {
    await requireSuperAdmin(req);
    const { name } = await context.params;
    const file = backupFilePath(name);
    const stat = await fs.stat(file).catch(() => null);
    if (!stat?.isFile()) throw new HttpError(404, t('errors.backup.notFound'));

    const body = Readable.toWeb(createReadStream(file)) as unknown as ReadableStream;
    return new Response(body, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Length': String(stat.size),
        'Content-Disposition': 'attachment; filename="' + name + '"',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  });
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ name: string }> }) {
  return handle(async () => {
    await requireSuperAdmin(req);
    const { name } = await context.params;
    if (!(await removeBackup(name))) throw new HttpError(404, t('errors.backup.notFound'));
    return json({ removed: name });
  });
}
