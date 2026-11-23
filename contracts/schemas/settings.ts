import { z } from 'zod';
import { t } from '@i18n';
import { CONTRIBUTOR_AUDIENCES, DOWNLOAD_AUDIENCES } from '@contracts/settings';

/** What the super admin saves in Dashboard › Settings. Both switches are always sent together. */
export const siteSettingsSchema = z.object({
  albumDownloads: z.enum(DOWNLOAD_AUDIENCES, { message: t('validation.settings.audience') }),
  contributions: z.enum(CONTRIBUTOR_AUDIENCES, { message: t('validation.settings.audience') }),
});
