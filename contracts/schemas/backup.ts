import { z } from 'zod';
import { t } from '@i18n';
import { BACKUP_LIMITS } from '@contracts/backup';

/** What the owner saves in Dashboard › Backups. */
export const backupSettingsSchema = z.object({
  enabled: z.boolean(),
  everyHours: z
    .number()
    .int()
    .min(BACKUP_LIMITS.everyHours.min, t('validation.backup.interval'))
    .max(BACKUP_LIMITS.everyHours.max, t('validation.backup.interval')),
  keep: z
    .number()
    .int()
    .min(BACKUP_LIMITS.keep.min, t('validation.backup.keep'))
    .max(BACKUP_LIMITS.keep.max, t('validation.backup.keep')),
  includeMedia: z.boolean(),
});
