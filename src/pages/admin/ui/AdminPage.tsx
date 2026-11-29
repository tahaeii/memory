import { redirect } from 'next/navigation';
import type { BackupStateDto } from '@contracts/backup';
import { loadEvents } from '@/entities/event/server';
import { loadMediaPage, loadSummary } from '@/entities/media/server';
import { loadAccount, loadPasscodeStatus, loadUsers } from '@/entities/user/server';
import { getServerViewer } from '@/shared/api/server-session';
import { getSiteConfig } from '@/shared/config/site.server';
import { backupSchedule } from '@server/backup/backup.schedule';
import { listBackups } from '@server/backup/backup.service';
import { getBackupSettings, getLastBackupRun, getSiteSettings } from '@server/settings/settings.service';
import { backupsDir } from '@server/storage/paths';
import { Container } from '@/shared/ui/Container';
import { AdminDashboard } from './AdminDashboard';

/** Everything the Backups section needs, in one read. */
async function loadBackupState(): Promise<BackupStateDto> {
  const [settings, files, lastRun] = await Promise.all([
    getBackupSettings(),
    listBackups(),
    getLastBackupRun(),
  ]);
  return { settings, files, lastRun, nextRunAt: backupSchedule.nextRunAt(), folder: backupsDir() };
}

export async function AdminPage() {
  const viewer = await getServerViewer();
  const account = await loadAccount();
  if (!account) redirect('/admin/login');

  const isSuperAdmin = viewer.role === 'superadmin';
  const { friendsEnabled } = await getSiteConfig();
  const [summary, firstPage, events, users, passcode, deletedPage, site, pendingPage, backups] =
    await Promise.all([
      loadSummary(),
      loadMediaPage({ limit: 60 }),
      loadEvents(),
      isSuperAdmin ? loadUsers() : Promise.resolve(null),
      friendsEnabled && viewer.privateAccess ? loadPasscodeStatus() : Promise.resolve(null),
      isSuperAdmin ? loadMediaPage({ limit: 60, deleted: true }) : Promise.resolve(null),
      isSuperAdmin ? getSiteSettings() : Promise.resolve(null),
      loadMediaPage({ limit: 60, pending: true }),
      isSuperAdmin ? loadBackupState() : Promise.resolve(null),
    ]);
  return (
    <Container className='py-8 sm:py-10'>
      <AdminDashboard
        account={account}
        summary={summary}
        firstPage={firstPage}
        events={events}
        users={users}
        passcode={passcode}
        deletedPage={deletedPage}
        site={site}
        pendingPage={pendingPage}
        backups={backups}
      />
    </Container>
  );
}
