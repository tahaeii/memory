'use client';

import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { plural, t } from '@i18n';
import { Button } from '@/shared/ui/Button';
import { FloatingBar } from '@/shared/ui/FloatingBar';

interface ReviewSelectionBarProps {
  count: number;
  busy: boolean;
  onAccept: () => void;
  onRefuse: () => void;
  onClear: () => void;
}

/** Floating toolbar for the items a visitor sent in: accept them, or turn them down. */
export function ReviewSelectionBar({ count, busy, onAccept, onRefuse, onClear }: ReviewSelectionBarProps) {
  // Keep the last number on screen while the bar sinks out.
  const [shown, setShown] = useState(count);
  if (count > 0 && count !== shown) setShown(count);
  return (
    <FloatingBar open={count > 0}>
      <span className='text-fg text-sm font-medium tabular-nums'>
        {plural('media.selection.count', shown)}
      </span>
      <Button size='sm' disabled={busy} onClick={onAccept}>
        <Check className='size-4' /> {t('contribute.review.accept')}
      </Button>
      <Button size='sm' variant='danger' disabled={busy} onClick={onRefuse}>
        <Trash2 className='size-4' /> {t('media.delete.confirm')}
      </Button>
      <Button size='sm' variant='ghost' onClick={onClear}>
        {t('common.actions.clear')}
      </Button>
    </FloatingBar>
  );
}
