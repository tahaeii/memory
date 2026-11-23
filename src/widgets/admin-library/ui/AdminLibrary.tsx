'use client';

import { useMemo, useState } from 'react';
import { plural, t } from '@i18n';
import type { EventDto } from '@/entities/event';
import {
  LoadState,
  SelectableGrid,
  useInfiniteMedia,
  useVideoStatus,
  type MediaKind,
  type MediaPageDto,
  type Visibility,
} from '@/entities/media';
import { useSession } from '@/entities/session';
import {
  deleteWording,
  EditDateDialog,
  MediaAdminActions,
  SelectionBar,
  useMediaMutations,
} from '@/features/manage-media';
import { MediaViewer } from '@/features/media-viewer';
import { useSelection } from '@/shared/lib/use-selection';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Notice } from '@/shared/ui/Notice';
import { Select, type SelectOption } from '@/shared/ui/select';

interface AdminLibraryProps {
  initial: MediaPageDto;
  events: EventDto[];
  /** How many items arrived without a date of their own, for the shortcut to them. */
  needsDateCount: number;
  /** Increase to make the library reload (after uploads or edits elsewhere). */
  version: number;
  onChanged: () => void;
}

const KIND_OPTIONS: Array<SelectOption<'' | MediaKind>> = [
  { value: '', label: t('admin.library.allTypes') },
  { value: 'photo', label: t('admin.library.photosOnly') },
  { value: 'video', label: t('admin.library.videosOnly') },
];

const VISIBILITY_OPTIONS: Array<SelectOption<'' | Visibility>> = [
  { value: '', label: t('admin.library.allAccess') },
  { value: 'public', label: t('admin.library.publicOnly') },
  { value: 'private', label: t('admin.library.privateOnly') },
];

/** "Needs a date" finds the items that reached the archive without one of their own. */
const DATE_OPTIONS: Array<SelectOption<'' | 'needs'>> = [
  { value: '', label: t('admin.library.anyDate') },
  { value: 'needs', label: t('admin.library.needsDate') },
];

/** Every item in a square grid with multi-select, bulk actions and the viewer. */
export function AdminLibrary({ initial, events, needsDateCount, version, onChanged }: AdminLibraryProps) {
  const { role, privateAccess } = useSession();
  const [eventSlug, setEventSlug] = useState('');
  const [visibility, setVisibility] = useState<'' | Visibility>('');
  const [kind, setKind] = useState<'' | MediaKind>('');
  const [dated, setDated] = useState<'' | 'needs'>('');
  const filters = useMemo(
    () => ({
      event: eventSlug || undefined,
      visibility: visibility || undefined,
      kind: kind || undefined,
      needsDate: dated === 'needs' || undefined,
    }),
    [eventSlug, visibility, kind, dated],
  );
  const { items, total, hasMore, loading, error, loadMore, sentinelRef, replace } = useInfiniteMedia(
    initial,
    filters,
    version,
  );
  const selection = useSelection(items.map((item) => item.id));
  const [active, setActive] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingDate, setEditingDate] = useState(false);
  const mutations = useMediaMutations(onChanged);
  const ids = selection.ids;
  const wording = deleteWording(role, ids.length);
  // The date editor works on what is selected, or on the open item when nothing is.
  const chosen = useMemo(
    () => items.filter((item) => selection.selected.has(item.id)),
    [items, selection.selected],
  );

  useVideoStatus(items, replace);

  return (
    <div className='pb-24'>
      <div className='mb-5 flex flex-wrap items-center gap-3'>
        <Select
          label={t('admin.library.filterEvent')}
          size='sm'
          className='w-full sm:w-52'
          value={eventSlug}
          onChange={setEventSlug}
          options={[
            { value: '', label: t('admin.library.allEvents') },
            ...events.map((event) => ({ value: event.slug, label: event.title })),
          ]}
        />
        <Select
          label={t('admin.library.filterType')}
          size='sm'
          className='w-full sm:w-44'
          value={kind}
          onChange={setKind}
          options={KIND_OPTIONS}
        />
        {privateAccess && (
          <Select
            label={t('admin.library.filterAccess')}
            size='sm'
            className='w-full sm:w-44'
            value={visibility}
            onChange={setVisibility}
            options={VISIBILITY_OPTIONS}
          />
        )}
        <Select
          label={t('admin.library.filterDate')}
          size='sm'
          className='w-full sm:w-40'
          value={dated}
          onChange={setDated}
          options={DATE_OPTIONS}
        />
        <span className='text-muted text-sm tabular-nums'>{plural('admin.library.items', total)}</span>
        <div className='ml-auto flex gap-2'>
          <Button variant='secondary' size='sm' onClick={selection.selectAll}>
            {t('admin.library.selectLoaded')}
          </Button>
        </div>
      </div>

      {needsDateCount > 0 && dated !== 'needs' && (
        <div className='mb-5'>
          <Notice tone='info'>
            {plural('admin.library.needsDateHint', needsDateCount)}{' '}
            <button
              type='button'
              onClick={() => setDated('needs')}
              className='link-underline font-medium underline'>
              {t('admin.library.needsDate')}
            </button>
          </Notice>
        </div>
      )}

      {items.length === 0 && !loading ? (
        <EmptyState title={t('admin.library.emptyTitle')}>{t('admin.library.emptyText')}</EmptyState>
      ) : (
        <SelectableGrid
          items={items}
          selected={selection.selected}
          onToggle={selection.toggle}
          onOpen={setActive}
        />
      )}

      <LoadState
        sentinelRef={sentinelRef}
        hasMore={hasMore}
        loading={loading}
        error={error ?? mutations.error}
      />

      <SelectionBar
        count={ids.length}
        ids={ids}
        events={events}
        busy={mutations.busy}
        canChangeVisibility={privateAccess}
        onVisibility={(value) => void mutations.update(ids, { visibility: value })}
        onMove={(eventId) => void mutations.update(ids, { eventId })}
        onDate={() => setEditingDate(true)}
        onDelete={() => setConfirmDelete(true)}
        onClear={selection.clear}
      />

      <EditDateDialog
        items={chosen}
        open={editingDate}
        onClose={() => setEditingDate(false)}
        onSaved={() => {
          setEditingDate(false);
          onChanged();
        }}
      />

      <ConfirmDialog
        open={confirmDelete}
        title={wording.title}
        confirmLabel={wording.confirm}
        loading={mutations.busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          if (await mutations.remove(ids)) {
            setConfirmDelete(false);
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
