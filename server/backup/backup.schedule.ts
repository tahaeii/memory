import { singleton } from '@server/lib/singleton';
import { getBackupSettings, getLastBackupRun } from '@server/settings/settings.service';
import { runBackup } from './backup.service';

const HOUR_MS = 60 * 60 * 1000;
/** After a restart, wait a little before catching up on an overdue backup, so the start is quick. */
const CATCH_UP_MS = 60 * 1000;

/**
 * Runs the backup on its own, while the owner has switched it on.
 *
 * There is no cron here and no second process: one timer inside the server, set again after every
 * run. When the server was down over a due time, the backup is written shortly after it comes
 * back, so a machine that is switched off at night still gets its daily archive.
 */
class BackupSchedule {
  private timer: NodeJS.Timeout | null = null;
  private dueAt: number | null = null;
  private running = false;

  /** When the next run is due, while it is switched on. */
  nextRunAt(): string | null {
    return this.dueAt === null ? null : new Date(this.dueAt).toISOString();
  }

  /** Reads the settings and sets (or clears) the timer. Safe to call as often as they change. */
  async reschedule(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.dueAt = null;

    const settings = await getBackupSettings();
    if (!settings.enabled) return;

    const last = await getLastBackupRun();
    const lastAt = last?.at ? Date.parse(last.at) : NaN;
    const due = Number.isNaN(lastAt)
      ? Date.now() + CATCH_UP_MS
      : Math.max(lastAt + settings.everyHours * HOUR_MS, Date.now() + CATCH_UP_MS);
    this.dueAt = due;
    // setTimeout cannot be trusted past about 24 days, so a long wait is split into steps.
    const wait = Math.min(due - Date.now(), 6 * HOUR_MS);
    this.timer = setTimeout(() => void this.wake(), Math.max(wait, 1000));
    this.timer.unref?.();
  }

  /** Writes a backup when one is due, then sets the next timer either way. */
  private async wake(): Promise<void> {
    if (this.running) return;
    const settings = await getBackupSettings().catch(() => null);
    if (!settings?.enabled) {
      await this.reschedule().catch(() => undefined);
      return;
    }
    if (this.dueAt !== null && Date.now() < this.dueAt) {
      await this.reschedule().catch(() => undefined);
      return;
    }
    this.running = true;
    try {
      await runBackup({ includeMedia: settings.includeMedia, keep: settings.keep });
    } catch (error) {
      console.error('[backup] scheduled run failed', error);
    } finally {
      this.running = false;
      await this.reschedule().catch(() => undefined);
    }
  }
}

export const backupSchedule = singleton('backup-schedule', () => new BackupSchedule());
