import type { StudentHold } from '@slotgate/sdk';
import { useQuery } from '@tanstack/react-query';
import { describeFailure, type Failure } from './failure-notice.tsx';
import { catalogKey } from './query-keys.ts';
import { type Catalog, type CatalogSection, type Meeting, SchoolServerError } from './school-server.ts';
import { useSchoolServer } from './sign-in.tsx';

/** The catalog of the school with its sections found by code, as the pages join them to the sections of Slot Gate. */
export interface IndexedCatalog extends Catalog {
  readonly byCode: ReadonlyMap<string, CatalogSection>;
}

/**
 * Reads the catalog of the school once a session, since it does not change during a round. A student who opened the
 * list before the round opens then sends the school server no read of it at the opening. Signing out drops it.
 */
export function useCatalog() {
  const server = useSchoolServer();
  return useQuery({
    queryKey: catalogKey,
    queryFn: ({ signal }) => server.readCatalog(signal),
    select: indexByCode,
    staleTime: Number.POSITIVE_INFINITY,
    // Kept while no page shows it, such as on the registration result, so that coming back does not read it again.
    gcTime: Number.POSITIVE_INFINITY,
  });
}

export function indexByCode(catalog: Catalog): IndexedCatalog {
  return { ...catalog, byCode: new Map(catalog.sections.map((section) => [section.code, section])) };
}

/** The credits and the tuition of `holds` together. A section that the catalog does not hold adds nothing to them. */
export function totalsOf(
  holds: readonly StudentHold[],
  catalog: IndexedCatalog,
): { readonly credits: number; readonly tuition: number } {
  const entries = holds.flatMap((hold) => catalog.byCode.get(hold.sectionCode) ?? []);
  return {
    credits: entries.reduce((sum, { credits }) => sum + credits, 0),
    tuition: entries.reduce((sum, { tuition }) => sum + tuition, 0),
  };
}

/** A weekly meeting as "Thứ 2, tiết 1–3, P101". */
export function describeMeeting(meeting: Meeting): string {
  return `Thứ ${meeting.day}, tiết ${meeting.firstPeriod}–${meeting.lastPeriod}, ${meeting.room}`;
}

const dong = new Intl.NumberFormat('vi-VN');

/** An amount in đồng, grouped with dots as in Vietnamese, such as "1.500.000". */
export function formatDong(amount: number): string {
  return dong.format(amount);
}

/** The date of `instant` in the time zone of the school, such as "28/11/2026" (TS-14). */
export function formatSchoolDate(instant: Date, timeZone: string): string {
  const date = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone });
  return date.format(instant);
}

/** Explains a catalog that did not load; the school server answers 401 once the session has expired. */
export function describeCatalogFailure(error: unknown): Failure {
  const failed = 'Không tải được thông tin lớp của Trường Demo';
  return error instanceof SchoolServerError && error.status !== 401
    ? { kind: 'retryable', message: `${failed} (mã lỗi ${error.code}).` }
    : describeFailure(error, failed);
}
