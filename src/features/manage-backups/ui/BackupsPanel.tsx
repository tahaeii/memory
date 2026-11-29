'use client';

import { useState } from 'react';
import { Archive, Download, Play, Trash2 } from 'lucide-react';
import { plural, t } from '@i18n';
import { rich } from '@i18n/rich';
import { BACKUP_INTERVALS, BACKUP_LIMITS, type BackupStateDto } from '@contracts/backup';
import { formatBytes, formatDateTime } from '@/shared/lib/format';
import { Button, buttonStyles } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { Field } from '@/shared/ui/Field';
import { IconButton } from '@/shared/ui/IconButton';
import { Input } from '@/shared/ui/Input';
import { Notice } from '@/shared/ui/Notice';
import { NoticeSlot } from '@/shared/ui/NoticeSlot';
import { Select } from '@/shared/ui/select';
import { Switch } from '@/shared/ui/Switch';
import { useBackups } from '../model/use-backups';

const intervalOptions = BACKUP_INTERVALS.map((hours) => ({
  value: String(hours),
  label: t(`backup.intervals.${hours}`),
}));

/**
 * The owner's backup section: a switch, how often, how many to keep, whether the photos go in,
 * a button to write one now, and the archives that are on disk.
 */
export function BackupsPanel({ initial }: { initial: BackupStateDto }) {
  const backups = useBackups(initial);
  const { state, draft } = backups;
  const [removing, setRemoving] = useState<string | null>(null);

  return (
    <div className='space-y-6'>
      <Notice tone='warning'>{t('backup.secrets')}</Notice>

      <div className='space-y-5'>
        <Field label={t('backup.on')} as='group' help={t('backup.onHint')}>
          <div className='flex items-center gap-3'>
            <Switch
              checked={draft.enabled}
              onChange={(value) => backups.set('enabled', value)}
              label={t('backup.on')}
            />
            <span className='text-muted text-sm'>
              {state.settings.enabled && state.nextRunAt
                ? t('backup.next', { when: formatDateTime(state.nextRunAt) })
                : null}
            </span>
          </div>
        </Field>

        <div className='grid gap-4 sm:grid-cols-2'>
          <Field label={t('backup.every')} as='group'>
            <Select
              label={t('backup.every')}
              value={String(draft.everyHours)}
              onChange={(value) => backups.set('everyHours', Number(value))}
              options={
                intervalOptions.some((option) => option.value === String(draft.everyHours))
                  ? intervalOptions
                  : [...intervalOptions, { value: String(draft.everyHours), label: String(draft.everyHours) }]
              }
            />
          </Field>
          <Field label={t('backup.keep')} help={t('backup.keepHint')}>
            <Input
              name='keep'
              inputMode='numeric'
              value={String(draft.keep)}
              onChange={(event) => backups.set('keep', Number(event.target.value.replace(/\D/g, '')) || 1)}
              min={BACKUP_LIMITS.keep.min}
              max={BACKUP_LIMITS.keep.max}
            />
          </Field>
        </div>

        <Field label={t('backup.withMedia')} as='group' help={t('backup.withMediaHint')}>
          <Switch
            checked={draft.includeMedia}
            onChange={(value) => backups.set('includeMedia', value)}
            label={t('backup.withMedia')}
          />
        </Field>

        <NoticeSlot tone='error' message={backups.error} />

        <div className='flex flex-wrap items-center gap-3'>
          <Button
            loading={backups.savingSettings}
            disabled={!backups.changed}
            onClick={() => void backups.save()}>
            {t('download.settings.save')}
          </Button>
          <Button variant='secondary' loading={backups.writing} onClick={() => void backups.writeOne()}>
            <Play className='size-4' /> {backups.writing ? t('backup.running') : t('backup.runNow')}
          </Button>
          <span className='text-muted text-sm'>
            {state.lastRun === null
              ? t('backup.never')
              : state.lastRun.ok
                ? t('backup.lastOk', {
                    when: formatDateTime(state.lastRun.at),
                    size: formatBytes(state.lastRun.bytes),
                    count: plural('backup.items', state.lastRun.items),
                  })
                : t('backup.lastFailed', {
                    when: formatDateTime(state.lastRun.at),
                    error: state.lastRun.error ?? '',
                  })}
          </span>
        </div>
      </div>

      <div className='border-line border-t pt-5'>
        <div className='mb-3 flex flex-wrap items-baseline justify-between gap-2'>
          <h3 className='type-heading text-base'>{t('backup.files.title')}</h3>
          <p className='text-muted font-mono text-xs break-all'>
            {t('backup.folder', { path: state.folder })}
          </p>
        </div>
        {state.files.length === 0 ? (
          <p className='text-muted text-sm'>{t('backup.files.none')}</p>
        ) : (
          <ul className='border-line-soft divide-line-soft divide-y rounded-xl border'>
            {state.files.map((file) => (
              <li key={file.name} className='flex flex-wrap items-center gap-3 px-4 py-3 text-sm'>
                <Archive className='text-muted size-4 shrink-0' aria-hidden />
                <span className='min-w-0 flex-1'>
                  <span className='block truncate font-medium'>{file.name}</span>
                  <span className='text-muted text-xs tabular-nums'>
                    {formatDateTime(file.at)} · {formatBytes(file.bytes)} ·{' '}
                    {file.includesMedia ? t('backup.files.full') : t('backup.files.catalogue')}
                  </span>
                </span>
                <a
                  href={'/api/backups/' + encodeURIComponent(file.name)}
                  download=''
                  className={buttonStyles('secondary', 'sm')}>
                  <Download className='size-4' /> {t('backup.files.download')}
                </a>
                <IconButton
                  label={t('backup.files.remove')}
                  disabled={backups.removing}
                  onClick={() => setRemoving(file.name)}>
                  <Trash2 className='size-4' />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className='border-line border-t pt-5'>
        <h3 className='type-heading text-base'>{t('backup.restore.title')}</h3>
        <p className='text-muted mt-1 text-sm leading-relaxed text-pretty'>
          {rich('backup.restore.body', {
            code: (text) => <code className='bg-subtle rounded px-1 py-0.5 font-mono text-xs'>{text}</code>,
          })}
        </p>
      </div>

      <ConfirmDialog
        open={removing !== null}
        title={t('backup.files.removeTitle')}
        confirmLabel={t('backup.files.remove')}
        loading={backups.removing}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          if (removing && (await backups.remove(removing))) setRemoving(null);
        }}>
        {t('backup.files.removeBody')}
      </ConfirmDialog>
    </div>
  );
}
