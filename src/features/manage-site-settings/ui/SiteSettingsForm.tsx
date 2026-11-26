'use client';

import { useState } from 'react';
import { t } from '@i18n';
import { siteSettingsSchema } from '@contracts/schemas/settings';
import { CONTRIBUTOR_AUDIENCES, DOWNLOAD_AUDIENCES, type SiteSettingsDto } from '@contracts/settings';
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

const contributionOptions = CONTRIBUTOR_AUDIENCES.map((audience) => ({
  value: audience,
  label: t(`contribute.settings.audiences.${audience}`),
}));

/**
 * The two switches that decide what visitors may do: take a whole album away, and send photos in.
 * The super admin sets them; the server checks them on every request, so turning one back narrows
 * what is possible at once.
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
  const changed =
    form.values.albumDownloads !== settings.albumDownloads ||
    form.values.contributions !== settings.contributions;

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
      <Field
        label={t('contribute.settings.label')}
        error={form.errors.contributions}
        as='group'
        help={
          form.values.contributions === 'friends' && !site.friendsEnabled
            ? t('contribute.settings.friendsOff')
            : t(`contribute.settings.help.${form.values.contributions}`)
        }>
        <Select
          label={t('contribute.settings.label')}
          className='sm:w-80'
          value={form.values.contributions}
          onChange={(value) => {
            setSaved(false);
            form.set('contributions', value);
          }}
          options={contributionOptions}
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
