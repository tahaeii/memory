import type { NextRequest } from 'next/server';
import { handle, json, readBody, requireStaff } from '@server/http/api';
import { approveSchema } from '@server/media/media.schemas';
import { approveContributions } from '@server/media/media.service';

export const dynamic = 'force-dynamic';

/**
 * Accepts what visitors sent in (staff). The items join the gallery with the audience and the
 * event given here; without an event each keeps the one its sender suggested. Turning something
 * down is an ordinary delete, so it follows the same rules as everything else.
 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const viewer = await requireStaff(req);
    const input = await readBody(req, approveSchema);
    return json({ approved: await approveContributions(input, viewer) });
  });
}
