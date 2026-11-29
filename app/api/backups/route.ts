import type { NextRequest } from 'next/server';
import { backupSettingsSchema } from '@contracts/schemas/backup';
import type { BackupStateDto } from '@contracts/backup';
import { backupSchedule } from '@server/backup/backup.schedule';
import { listBackups, runBackup } from '@server/backup/backup.service';
import { handle, json, readBody, requireSuperAdmin } from '@server/http/api';
import { getBackupSettings, getLastBackupRun, setBackupSettings } from '@server/settings/settings.service';
import { backupsDir } from '@server/storage/paths';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Everything the Backups section shows. Only the owner of the archive may see or change it. */
async function state(): Promise<BackupStateDto> {
  const [settings, files, lastRun] = await Promise.all([
    getBackupSettings(),
    listBackups(),
    getLastBackupRun(),
  ]);
  return { settings, files, lastRun, nextRunAt: backupSchedule.nextRunAt(), folder: backupsDir() };
}

export async function GET(req: NextRequest) {
  return handle(async () => {
    await requireSuperAdmin(req);
    return json(await state());
  });
}

/** Saves the schedule and sets the timer again, so switching it off takes effect at once. */
export async function PUT(req: NextRequest) {
  return handle(async () => {
    await requireSuperAdmin(req);
    await setBackupSettings(await readBody(req, backupSettingsSchema));
    await backupSchedule.reschedule();
    return json(await state());
  });
}

/** Writes one now, with the settings that are in force. */
export async function POST(req: NextRequest) {
  return handle(async () => {
    await requireSuperAdmin(req);
    const settings = await getBackupSettings();
    const run = await runBackup({ includeMedia: settings.includeMedia, keep: settings.keep });
    await backupSchedule.reschedule();
    return json({ run, ...(await state()) }, run.ok ? 201 : 500);
  });
}
