'use client';

import { useMemo, useState } from 'react';
import { plural, t } from '@i18n';
import type { EventDto } from '@/entities/event';
import {
  LoadState,
  SelectableGrid,
  useInfiniteMedia,
  useVideoStatus,
  type MediaDto,
  type MediaPageDto,
} from '@/entities/media';
import { useSession } from '@/entities/session';
import { deleteWording, MediaAdminActions, useMediaMutations } from '@/features/manage-media';
import { MediaViewer } from '@/features/media-viewer';
import { ApproveDialog, ReviewSelectionBar } from '@/features/review-contributions';
import { formatShortDate } from '@/shared/lib/format';
import { useSelection } from '@/shared/lib/use-selection';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Notice } from '@/shared/ui/Notice';

interface ReviewLibraryProps {
  initial: MediaPageDto;
  events: EventDto[];
  /** Increase to make the list reload. */
  version: number;
  onChanged: () => void;
}

/** "Leila, 2 Dec 2026 · suggests Summer Retreat" — who sent it, when, and where they think it goes. */
function caption(item: MediaDto): string | null {
  if (!item.review) return null;
  const who = item.review.from
    ? t('contribute.review.from', { name: item.review.from })
    : t('contribute.review.anonymous');
  const when = formatShortDate(item.review.at);
  const where = item.review.event
    ? ' · ' + t('contribute.review.suggests', { event: item.review.event.title })
    : '';
  return who + ', ' + when + where;
}

/**
 * What visitors sent in, oldest first. None of it is in the gallery yet: accepting an item puts it
 * there, turning it down deletes it like anything else, so an admin's refusal still waits for the
 * super admin and can be undone.
 */
export function ReviewLibrary({ initial, events, version, onChanged }: ReviewLibraryProps) {
  const { role } = useSession();
  const filters = useMemo(() => ({ pending: true }), []);
  const { items, total, hasMore, loading, error, loadMore, sentinelRef, replace } = useInfiniteMedia(
    initial,
    filters,
    version,
  );
  const selection = useSelection(items.map((item) => item.id));
  const [active, setActive] = useState<number | null>(null);
  const [approving, setApproving] = useState(false);
  const [refusing, setRefusing] = useState(false);
  const [accepted, setAccepted] = useState(0);
  const mutations = useMediaMutations(onChanged);
  const ids = selection.ids;
  const wording = deleteWording(role, ids.length);
  const notes = items.filter((item) => item.review?.note);

  useVideoStatus(items, replace);

  return (
    <div className='pb-24'>
      <div className='mb-5 flex flex-wrap items-center gap-3'>
        <span className='text-muted text-sm tabular-nums'>{plural('admin.library.items', total)}</span>
        <div className='ml-auto flex gap-2'>
          <Button variant='secondary' size='sm' onClick={selection.selectAll}>
            {t('admin.library.selectLoaded')}
          </Button>
        </div>
      </div>

      {accepted > 0 && (
        <div className='mb-5'>
          <Notice tone='success' onDismiss={() => setAccepted(0)}>
            {plural('contribute.review.accepted', accepted)}
          </Notice>
        </div>
      )}

      {notes.length > 0 && (
        <ul className='border-line-soft bg-canvas mb-5 space-y-2 rounded-xl border p-4 text-sm'>
          {notes.map((item) => (
            <li key={item.id} className='text-muted'>
              <span className='text-fg font-medium'>
                {item.review?.from ?? t('contribute.review.anonymous')}
              </span>
              {': '}
              {item.review?.note}
            </li>
          ))}
        </ul>
      )}

      {items.length === 0 && !loading ? (
        <EmptyState title={t('contribute.review.emptyTitle')}>{t('contribute.review.emptyText')}</EmptyState>
      ) : (
        <SelectableGrid
          items={items}
          selected={selection.selected}
          onToggle={selection.toggle}
          onOpen={setActive}
          caption={caption}
        />
      )}

      <LoadState
        sentinelRef={sentinelRef}
        hasMore={hasMore}
        loading={loading}
        error={error ?? mutations.error}
      />

      <ReviewSelectionBar
        count={ids.length}
        busy={mutations.busy}
        onAccept={() => setApproving(true)}
        onRefuse={() => setRefusing(true)}
        onClear={selection.clear}
      />

      <ApproveDialog
        ids={ids}
        events={events}
        open={approving}
        onClose={() => setApproving(false)}
        onApproved={(count) => {
          setApproving(false);
          setAccepted(count);
          selection.clear();
          onChanged();
        }}
      />

      <ConfirmDialog
        open={refusing}
        title={wording.title}
        confirmLabel={wording.confirm}
        loading={mutations.busy}
        onCancel={() => setRefusing(false)}
        onConfirm={async () => {
          if (await mutations.remove(ids)) {
            setRefusing(false);
            selection.clear();
          }
        }}>
        {wording.body}
      </ConfirmDialog>

      {active !== null && (
        <MediaViewer
          items={items}
          index={active}
          hasMore={hasMore}
          onIndexChange={setActive}
          onNeedMore={() => void loadMore()}
          onClose={() => setActive(null)}
          actions={(item) => {
            const leave = () => {
              setActive(null);
              onChanged();
            };
            return (
              <MediaAdminActions item={item} onUpdated={onChanged} onDateChanged={leave} onDeleted={leave} />
            );
          }}
        />
      )}
    </div>
  );
}
