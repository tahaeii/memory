import type { SiteSettingsDto } from '@contracts/settings';
import { apiFetch } from '@/shared/api/http';

export function saveSiteSettings(settings: SiteSettingsDto): Promise<SiteSettingsDto> {
  return apiFetch('/settings/site', { method: 'PUT', json: settings });
}
