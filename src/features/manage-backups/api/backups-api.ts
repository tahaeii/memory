import type { BackupSettingsDto, BackupStateDto } from '@contracts/backup';
import { apiFetch } from '@/shared/api/http';

export function fetchBackups(): Promise<BackupStateDto> {
  return apiFetch('/backups');
}

export function saveBackupSettings(settings: BackupSettingsDto): Promise<BackupStateDto> {
  return apiFetch('/backups', { method: 'PUT', json: settings });
}

/** Writes one now. The answer carries the run and the state the section should show afterwards. */
export function runBackupNow(): Promise<BackupStateDto> {
  return apiFetch('/backups', { method: 'POST' });
}

export function deleteBackup(name: string): Promise<{ removed: string }> {
  return apiFetch('/backups/' + encodeURIComponent(name), { method: 'DELETE' });
}
