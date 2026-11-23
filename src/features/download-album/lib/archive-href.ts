import type { MediaFilters } from '@/entities/media';

/** What a bulk download can be asked for: the same filters the gallery uses, or a list of items. */
export interface ArchiveRequest extends Pick<MediaFilters, 'event' | 'year' | 'kind' | 'visibility'> {
  ids?: readonly string[];
}

/** The address of the archive. It is a plain link, so the browser downloads it itself. */
export function archiveHref(request: ArchiveRequest): string {
  const params = new URLSearchParams();
  if (request.event) params.set('event', request.event);
  if (request.year) params.set('year', String(request.year));
  if (request.kind) params.set('kind', request.kind);
  if (request.visibility) params.set('visibility', request.visibility);
  if (request.ids?.length) params.set('ids', request.ids.join(','));
  const query = params.toString();
  return '/api/media/archive' + (query ? '?' + query : '');
}
