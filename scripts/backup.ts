import { getBackupSettings } from '@server/settings/settings.service';
import { createBackup } from '@server/backup/backup.service';
import { backupsDir } from '@server/storage/paths';

/**
 * Writes one backup from the command line, for operators who would rather drive it with cron than
 * let the server keep its own schedule:
 *
 *   npm run backup                  the catalogue (accounts, settings, events, one record per item)
 *   npm run backup -- --with-media  the photos and videos as well
 *   npm run backup -- --keep 14     how many to keep afterwards
 *
 * Run it on the same machine and with the same DATA_DIR as the server. It only reads the data
 * folder, so it is safe to run while the server is up.
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const settings = await getBackupSettings();
  const keepAt = args.indexOf('--keep');
  const keep = keepAt === -1 ? settings.keep : Number(args[keepAt + 1]);
  const includeMedia = args.includes('--with-media') || settings.includeMedia;
  if (!Number.isFinite(keep) || keep < 1) {
    console.error('--keep needs a whole number of 1 or more.');
    process.exit(1);
  }

  const run = await createBackup({ includeMedia, keep: Math.floor(keep) });
  if (!run.ok) {
    console.error('Backup failed: ' + run.error);
    process.exit(1);
  }
  console.info(
    'Wrote ' + run.name + ' (' + run.bytes + ' bytes, ' + run.items + ' items) to ' + backupsDir(),
  );
}

void main();
