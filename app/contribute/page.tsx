import type { Metadata } from 'next';
import { t } from '@i18n';
import { ContributePage } from '@/pages/contribute';

export const metadata: Metadata = { title: t('contribute.pageTitle'), robots: { index: false } };

export default ContributePage;
