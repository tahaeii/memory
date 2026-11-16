'use client';

import { useState } from 'react';
import { CalendarClock, Eye, EyeOff, Trash2 } from 'lucide-react';
import { t } from '@i18n';
import type { MediaDto } from '@/entities/media';
import { useSession } from '@/entities/session';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { IconButton } from '@/shared/ui/IconButton';
import { deleteWording } from '../lib/delete-wording';
import { useMediaMutations } from '../model/use-media-mutations';
import { EditDateDialog } from './EditDateDialog';

interface MediaAdminActionsProps {
  item: MediaDto;
  onUpdated: () => void;
  /** Runs after the date was changed: the item moves in the library, so the viewer should step aside. */
  onDateChanged: () => void;
  onDeleted: () => void;
}

/** Visibility toggle, date and delete for one item, shown inside the viewer for staff. */
export function MediaAdminActions({ item, onUpdated, onDateChanged, onDeleted }: MediaAdminActionsProps) {
  const { role, privateAccess } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [editingDate, setEditingDate] = useState(false);
  const updates = useMediaMutations(onUpdated);
  const deletion = useMediaMutations(onDeleted);
  const isPrivate = item.visibility === 'private';
  const wording = deleteWording(role, 1, item.kind);

  return (
    <>
      {privateAccess && (
        <IconButton
          label={isPrivate ? t('media.actions.makePublic') : t('media.actions.makePrivate')}
          disabled={updates.busy}
          onClick={() => void updates.update([item.id], { visibility: isPrivate ? 'public' : 'private' })}>
          {isPrivate ? <EyeOff className='size-5' /> : <Eye className='size-5' />}
        </IconButton>
      )}
      <IconButton label={t('media.actions.editDate')} onClick={() => setEditingDate(true)}>
        <CalendarClock className='size-5' />
      </IconButton>
      <IconButton label={t(`media.actions.delete.${item.kind}`)} onClick={() => setConfirming(true)}>
        <Trash2 className='size-5' />
      </IconButton>
      <EditDateDialog
        ids={[item.id]}
        takenAt={item.takenAt}
        open={editingDate}
        onClose={() => setEditingDate(false)}
        onSaved={() => {
          setEditingDate(false);
          onDateChanged();
        }}
      />
      <ConfirmDialog
        open={confirming}
        title={wording.title}
        confirmLabel={wording.confirm}
        loading={deletion.busy}
        onCancel={() => setConfirming(false)}
        onConfirm={async () => {
          if (await deletion.remove([item.id])) setConfirming(false);
        }}>
        {wording.body}
        {deletion.error && <span className='text-danger mt-2 block'>{deletion.error}</span>}
      </ConfirmDialog>
    </>
  );
}
