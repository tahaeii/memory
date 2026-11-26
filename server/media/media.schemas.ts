import { z } from 'zod';
import { t } from '@i18n';
import { CONTRIBUTION_LIMITS } from '@contracts/media';
import { dateChangeSchema } from '@contracts/schemas/media';
import { ID_PATTERN } from '@server/lib/ids';

const id = z.string().regex(ID_PATTERN, t('validation.invalidId'));
const visibility = z.enum(['public', 'private']);
/** A switch in a query string: `?deleted=true`. */
const flag = z.enum(['true', 'false']).transform((value) => value === 'true');

export const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(120).default(60),
  cursor: z.string().max(200).optional(),
  event: z.string().max(80).optional(),
  year: z.coerce.number().int().min(1990).max(2100).optional(),
  visibility: visibility.optional(),
  kind: z.enum(['photo', 'video']).optional(),
  deleted: flag.optional(),
  deletedBy: id.optional(),
  needsDate: flag.optional(),
  pending: flag.optional(),
});

export const uploadQuerySchema = z.object({
  name: z.string().min(1).max(255).default('upload'),
  visibility: visibility.default('public'),
  eventId: id.optional(),
  /** The file's last-modified time from the browser (ms since the epoch). */
  takenAt: z.coerce.number().int().min(0).max(4_102_444_800_000).optional(),
});

export const statusQuerySchema = z.object({
  ids: z
    .string()
    .max(1400)
    .transform((value) => value.split(',').filter(Boolean))
    .pipe(z.array(id).min(1).max(100)),
});

export const bulkPatchSchema = z
  .object({
    ids: z.array(id).min(1).max(500),
    visibility: visibility.optional(),
    eventId: id.nullable().optional(),
    date: dateChangeSchema.optional(),
  })
  .refine(
    (value) => value.visibility !== undefined || value.eventId !== undefined || value.date !== undefined,
    t('validation.nothingToUpdate'),
  );

export const idsSchema = z.object({ ids: z.array(id).min(1).max(500) });

/**
 * What a bulk download may ask for: one event, one year, one kind, one access level, or a list of
 * ids. The list is short on purpose: it travels in the address, which proxies refuse past a few
 * kilobytes, and a whole album is asked for by its event instead.
 */
export const archiveQuerySchema = z.object({
  event: z.string().max(80).optional(),
  year: z.coerce.number().int().min(1990).max(2100).optional(),
  kind: z.enum(['photo', 'video']).optional(),
  visibility: visibility.optional(),
  ids: z
    .string()
    .max(2600)
    .transform((value) => value.split(',').filter(Boolean))
    .pipe(z.array(id).min(1).max(200))
    .optional(),
});

/**
 * What travels with a file a visitor sends in. The name and the note are what they typed, so they
 * are kept short and are only ever shown to staff.
 */
export const contributionQuerySchema = z.object({
  name: z.string().min(1).max(255).default('upload'),
  eventId: id.optional(),
  from: z
    .string()
    .max(CONTRIBUTION_LIMITS.from, t('validation.contribution.fromLong', { max: CONTRIBUTION_LIMITS.from }))
    .optional(),
  note: z
    .string()
    .max(CONTRIBUTION_LIMITS.note, t('validation.contribution.noteLong', { max: CONTRIBUTION_LIMITS.note }))
    .optional(),
  /** The file's last-modified time from the browser (ms since the epoch). */
  takenAt: z.coerce.number().int().min(0).max(4_102_444_800_000).optional(),
});

/** What staff decide about the items they accept. */
export const approveSchema = z.object({
  ids: z.array(id).min(1).max(200),
  visibility: visibility.optional(),
  eventId: id.nullable().optional(),
});
