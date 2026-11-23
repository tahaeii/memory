import { t } from '@i18n';
import type { SiteSettingsDto } from '@contracts/settings';
import type { PasscodeStatusDto, UserDto } from '@/entities/user';
import { ChangePasswordForm } from '@/features/change-password';
import { FriendsPasscodeForm } from '@/features/friends-passcode';
import { SiteSettingsForm } from '@/features/manage-site-settings';
import { formatShortDate } from '@/shared/lib/format';
import { Panel } from '@/shared/ui/Panel';

/**
 * The account's own password, the friends passcode for staff with private access, and the
 * site-wide switches for the super admin.
 */
export function SettingsSection({
  account,
  passcode,
  site,
}: {
  account: UserDto;
  passcode: PasscodeStatusDto | null;
  /** The site-wide switches; only loaded for the super admin. */
  site: SiteSettingsDto | null;
}) {
  return (
    <div className='grid items-start gap-4 sm:gap-6 xl:grid-cols-2'>
      <Panel
        title={t('settings.password.title')}
        description={
          account.passwordChangedAt
            ? t('settings.password.changedOn', { date: formatShortDate(account.passwordChangedAt) })
            : t('settings.password.neverChanged')
        }>
        <ChangePasswordForm />
      </Panel>
      {passcode && (
        <Panel
          title={t('settings.passcode.title')}
          description={
            passcode.updatedAt
              ? t('settings.passcode.changedOn', { date: formatShortDate(passcode.updatedAt) })
              : t('settings.passcode.initial')
          }>
          <FriendsPasscodeForm />
        </Panel>
      )}
      {site && (
        <Panel title={t('download.settings.title')} description={t('download.settings.description')}>
          <SiteSettingsForm settings={site} />
        </Panel>
      )}
    </div>
  );
}
