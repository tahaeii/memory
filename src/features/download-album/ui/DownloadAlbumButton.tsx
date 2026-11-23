'use client';

import { Download } from 'lucide-react';
import { t } from '@i18n';
import { mayDownloadAlbums } from '@contracts/settings';
import { useSession } from '@/entities/session';
import { useSite } from '@/shared/config/site-context';
import { formatBytes, formatCount } from '@/shared/lib/format';
import { buttonStyles } from '@/shared/ui/Button';
import { archiveHref, type ArchiveRequest } from '../lib/archive-href';

interface DownloadAlbumButtonProps {
  /** What to pack: an event, a year, a selection, or everything when left empty. */
  request: ArchiveRequest;
  /** Wording of the button. */
  label: 'event' | 'gallery' | 'selection';
  /** Shown under the button when known, so nobody starts a download of an unexpected size. */
  items?: number;
  bytes?: number;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Starts a bulk download, if the site is set up to allow this visitor one. It is a plain link, so
 * the browser's own download manager takes over and the page stays usable while it runs.
 */
export function DownloadAlbumButton({
  request,
  label,
  items,
  bytes,
  size = 'md',
  className,
}: DownloadAlbumButtonProps) {
  const { role } = useSession();
  const { features } = useSite();
  if (!mayDownloadAlbums(role, features.albumDownloads)) return null;
  if (items === 0) return null;

  const amount =
    items !== undefined && bytes !== undefined
      ? t('download.album.amount', { count: formatCount(items), size: formatBytes(bytes) })
      : null;

  return (
    <a
      href={archiveHref(request)}
      // Downloads must not replace the page the visitor is looking at.
      download=''
      rel='nofollow'
      title={t('download.album.hint')}
      className={buttonStyles('secondary', size) + (className ? ' ' + className : '')}>
      <Download className='size-4' />
      <span>{t(`download.album.${label}`)}</span>
      {amount && (
        <span className='hidden text-xs font-normal tabular-nums opacity-70 sm:inline'>{amount}</span>
      )}
    </a>
  );
}
