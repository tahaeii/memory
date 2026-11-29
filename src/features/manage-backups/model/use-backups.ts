'use client';

import { useCallback, useState } from 'react';
import type { BackupSettingsDto, BackupStateDto } from '@contracts/backup';
import { useAsyncAction } from '@/shared/lib/use-async-action';
import { deleteBackup, runBackupNow, saveBackupSettings } from '../api/backups-api';

/**
 * The Backups section's state. The server answers every change with the whole picture, so the
 * list, the schedule and when the next run is due never drift apart.
 */
export function useBackups(initial: BackupStateDto) {
  const [state, setState] = useState(initial);
  const [draft, setDraft] = useState<BackupSettingsDto>(initial.settings);
  const settings = useAsyncAction();
  const writing = useAsyncAction();
  const removing = useAsyncAction();

  const apply = useCallback((next: BackupStateDto) => {
    setState(next);
    setDraft(next.settings);
  }, []);

  const changed =
    draft.enabled !== state.settings.enabled ||
    draft.everyHours !== state.settings.everyHours ||
    draft.keep !== state.settings.keep ||
    draft.includeMedia !== state.settings.includeMedia;

  return {
    state,
    draft,
    changed,
    /** Changes one field of the form without saving it. */
    set: <K extends keyof BackupSettingsDto>(key: K, value: BackupSettingsDto[K]) =>
      setDraft((previous) => ({ ...previous, [key]: value })),
    savingSettings: settings.busy,
    writing: writing.busy,
    removing: removing.busy,
    error: settings.error ?? writing.error ?? removing.error,
    save: () =>
      settings.run(async () => {
        apply(await saveBackupSettings(draft));
      }),
    writeOne: () =>
      writing.run(async () => {
        apply(await runBackupNow());
      }),
    remove: (name: string) =>
      removing.run(async () => {
        await deleteBackup(name);
        setState((previous) => ({
          ...previous,
          files: previous.files.filter((file) => file.name !== name),
        }));
      }),
  };
}
