import 'server-only';
import { cache } from 'react';
import { getBranding } from '@server/branding/branding.service';
import { getSiteSettings } from '@server/settings/settings.service';
import type { SiteConfig } from './site';

/**
 * The site's branding and switches, read once per request (dashboard values, then SITE_*
 * variables, then defaults).
 */
export const getSiteConfig = cache(async (): Promise<SiteConfig> => ({
  ...(await getBranding()),
  features: await getSiteSettings(),
}));
