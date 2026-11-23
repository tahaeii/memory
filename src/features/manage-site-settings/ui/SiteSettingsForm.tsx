'use client';

import { useState } from 'react';
import { t } from '@i18n';
import { siteSettingsSchema } from '@contracts/schemas/settings';
import { DOWNLOAD_AUDIENCES, type SiteSettingsDto } from '@contracts/settings';
import { useForm } from '@/shared/lib/form';
import { useSite } from '@/shared/config/site-context';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { NoticeSlot } from '@/shared/ui/NoticeSlot';
import { Select } from '@/shared/ui/select';
import { saveSiteSettings } from '../api/site-settings-api';

const downloadOptions = DOWNLOAD_AUDIENCES.map((audience) => ({
  value: audience,
  label: t(`download.settings.audiences.${audience}`),
}));

/**
 * Who, besides the admins, may take a whole album away as one archive. The super admin sets it;
 * the server checks it on every request, so turning it back narrows access at once.
 */
export function SiteSettingsForm({ settings }: { settings: SiteSettingsDto }) {
  const site = useSite();
  const [saved, setSaved] = useState(false);
  const form = useForm({
    schema: siteSettingsSchema,
    initial: settings,
    onSubmit: async (next) => {
      await saveSiteSettings(next);
      setSaved(true);
    },
  });
  const changed = form.values.albumDownloads !== settings.albumDownloads;

  return (
    <form onSubmit={form.submit} noValidate className='space-y-4'>
      <Field
        label={t('download.settings.label')}
        error={form.errors.albumDownloads}
        as='group'
        help={
          form.values.albumDownloads === 'friends' && !site.friendsEnabled
            ? t('download.settings.friendsOff')
            : t('download.settings.help')
        }>
        <Select
          label={t('download.settings.label')}
          className='sm:w-80'
          value={form.values.albumDownloads}
          onChange={(value) => {
            setSaved(false);
            form.set('albumDownloads', value);
          }}
          options={downloadOptions}
        />
      </Field>
      <NoticeSlot tone='error' message={form.error} />
      <div className='flex items-center gap-3'>
        <Button type='submit' loading={form.pending} disabled={!changed}>
          {t('download.settings.save')}
        </Button>
        {saved && !changed && <span className='text-success-fg text-sm'>{t('download.settings.saved')}</span>}
      </div>
    </form>
  );
}
