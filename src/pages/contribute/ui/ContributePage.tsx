import { notFound } from 'next/navigation';
import { t } from '@i18n';
import { mayContribute } from '@contracts/settings';
import { loadEvents } from '@/entities/event/server';
import { ContributePanel } from '@/features/upload-media';
import { getServerSession } from '@/shared/api/server-session';
import { getSiteConfig } from '@/shared/config/site.server';
import { Container } from '@/shared/ui/Container';
import { Panel } from '@/shared/ui/Panel';
import { maxContributionBytes } from '@server/config';

/**
 * Where visitors add what they took. The page does not exist while the setting is off, and it is
 * not shown to someone the setting does not cover, so nobody is invited to a door that is shut.
 */
export async function ContributePage() {
  const [site, session] = await Promise.all([getSiteConfig(), getServerSession()]);
  if (!mayContribute(session.role, site.features.contributions)) notFound();
  const events = await loadEvents();

  return (
    <Container className='py-10 sm:py-12'>
      <h1 className='type-title'>{t('contribute.title')}</h1>
      <p className='text-muted mt-3 max-w-2xl text-lg leading-relaxed'>{t('contribute.intro')}</p>
      <div className='mt-8'>
        <Panel title={t('contribute.link')}>
          <ContributePanel events={events} maxBytes={maxContributionBytes()} />
        </Panel>
      </div>
    </Container>
  );
}
