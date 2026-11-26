import type { ApproveInput } from '@/entities/media';
import { apiFetch } from '@/shared/api/http';

/** Accepts what visitors sent in. Turning something down is an ordinary delete. */
export function approveContributions(input: ApproveInput): Promise<{ approved: number }> {
  return apiFetch('/contributions/approve', { method: 'POST', json: input });
}
