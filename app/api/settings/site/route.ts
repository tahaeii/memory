import type { NextRequest } from 'next/server';
import { siteSettingsSchema } from '@contracts/schemas/settings';
import { handle, json, readBody, requireSuperAdmin } from '@server/http/api';
import { getSiteSettings, setSiteSettings } from '@server/settings/settings.service';

export const dynamic = 'force-dynamic';

/** The site-wide switches. Only the super admin reads or changes them. */
export async function GET(req: NextRequest) {
  return handle(async () => {
    await requireSuperAdmin(req);
    return json(await getSiteSettings());
  });
}

export async function PUT(req: NextRequest) {
  return handle(async () => {
    await requireSuperAdmin(req);
    const next = await readBody(req, siteSettingsSchema);
    return json(await setSiteSettings(next));
  });
}
