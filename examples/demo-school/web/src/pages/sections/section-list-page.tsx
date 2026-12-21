import type { SeatHold, Section, SectionList, StudentHold } from '@slotgate/sdk';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CardTable, type Column } from '../../app/card-table.tsx';
import {
  describeCatalogFailure,
  describeMeeting,
  formatDong,
  type IndexedCatalog,
  useCatalog,
} from '../../app/catalog.ts';
import { describeFailure, type Failure, FailureNotice, isApiError } from '../../app/failure-notice.tsx';
import { shouldRetry } from '../../app/query-client.ts';
import { sectionsKey, studentHoldsKey } from '../../app/query-keys.ts';
import { describeHoldBlock, holdBlocks } from '../../app/registration-rules.ts';
import type { CatalogSection } from '../../app/school-server.ts';
import { useSeatCounts, withSeatCounts } from '../../app/seat-counts.ts';
import { useSlotGate } from '../../app/slot-gate.tsx';
import { useStudentHolds } from '../../app/student-holds.ts';
import { SelectedHolds } from './selected-holds.tsx';

/** Every open section with its seats left, where the student holds seats, above the sections the student has chosen. */
export function SectionListPage() {
  const client = useSlotGate();
  const sections = useQuery({
    queryKey: sectionsKey,
    queryFn: ({ signal }) => client.listSections({ signal }),
  });
  const seatCounts = useSeatCounts();
  const holding = useHoldSeat();
  // The seats come from Slot Gate and the rest of each row from the school, so the list does not wait for the catalog.
  const catalog = useCatalog();
  // The same query as the chosen sections below, so the rules of the school are checked without another call. Until it
  // answers, or when it fails, a student can hold any section: Slot Gate still gives one seat a section at most.
  const holds = useStudentHolds();
  return (
    <section aria-labelledby="sections-heading">
      <h1 id="sections-heading">Danh sách lớp học phần</h1>
      <p>
        Bấm “Giữ chỗ” là Slot Gate giữ chỗ cho bạn ngay, trong vài phút. Bấm “Xác nhận đăng ký” để đăng ký chính thức
        các lớp đã chọn.
      </p>
      {catalog.isSuccess && (
        <p>
          Đợt này bạn đăng ký được từ {catalog.data.credits.min} đến {catalog.data.credits.max} tín chỉ.
        </p>
      )}
      {catalog.isError && (
        <FailureNotice failure={describeCatalogFailure(catalog.error)} onRetry={() => catalog.refetch()} />
      )}
      {holding.status === 'error' && (
        <div className="hold-failure">
          <FailureNotice
            failure={describeHoldFailure(holding.error, holding.variables)}
            onRetry={() => holding.mutate(holding.variables)}
          />
        </div>
      )}
      {(() => {
        switch (sections.status) {
          case 'pending':
            return <p role="status">Đang tải danh sách lớp…</p>;
          case 'error':
            return (
              <FailureNotice
                failure={describeFailure(sections.error, 'Không tải được danh sách lớp')}
                onRetry={() => sections.refetch()}
              />
            );
          case 'success':
            return (
              <SectionTable
                sections={withSeatCounts(sections.data.sections, seatCounts)}
                catalog={catalog.data}
                chosen={holds.data?.holds ?? []}
                holdingSectionId={holding.isPending ? holding.variables.sectionId : undefined}
                onHold={(section) => holding.mutate(section)}
              />
            );
          default: {
            const unhandled: never = sections;
            throw new Error(`Unhandled query state ${String(unhandled)}`);
          }
        }
      })()}
      <SelectedHolds />
    </section>
  );
}

function useHoldSeat() {
  const client = useSlotGate();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (section: Section) => client.reserveSeat(section.sectionId),
    // Holding again returns the hold the student already has (ADR-0006), so a retry never holds a second seat.
    retry: (failureCount, error) => shouldRetry(failureCount, error),
    onMutate: () => ({ clickedAt: client.serverNow(), list: queryClient.getQueryData<SectionList>(sectionsKey) }),
    // The new hold joins the chosen sections below the list. The list itself is not read again, so that every hold at
    // the opening peak does not also load all sections; the page counts the seat itself.
    onSuccess: (hold, _section, { clickedAt, list }) => {
      // A list that arrived since the click may already count the seat, so it stays as it came.
      const isListOfClick = queryClient.getQueryData(sectionsKey) === list;
      if (list !== undefined && isListOfClick && isHeldSince(clickedAt, hold)) {
        queryClient.setQueryData(sectionsKey, withSeatTaken(list, hold.sectionId));
      }
      return queryClient.invalidateQueries({ queryKey: studentHoldsKey });
    },
    onError: async (error) => {
      // The section filled up or closed after the list arrived, so the list on the page is out of date.
      if (isApiError(error, 'SECTION_FULL') || isApiError(error, 'SECTION_NOT_FOUND')) {
        await queryClient.invalidateQueries({ queryKey: sectionsKey });
      }
    },
  });
}

// `serverNow` runs up to a second ahead of Slot Gate, so a new hold can seem that much older than the click.
const clockLeadMs = 1000;

/** Whether the click made this hold; Slot Gate returns an older one when the student already had it. */
function isHeldSince(clickedAt: Date, hold: SeatHold): boolean {
  return Date.parse(hold.heldAt) >= clickedAt.getTime() - clockLeadMs;
}

/** The list with one seat fewer in one section. */
function withSeatTaken(list: SectionList, sectionId: string): SectionList {
  return {
    sections: list.sections.map((section) =>
      section.sectionId === sectionId ? { ...section, seatsLeft: section.seatsLeft - 1 } : section,
    ),
  };
}

function SectionTable({
  sections,
  catalog,
  chosen,
  holdingSectionId,
  onHold,
}: {
  readonly sections: readonly Section[];
  readonly catalog: IndexedCatalog | undefined;
  /** The sections the student has held or registered for, against which the rules of the school are checked. */
  readonly chosen: readonly StudentHold[];
  readonly holdingSectionId: string | undefined;
  readonly onHold: (section: Section) => void;
}) {
  if (sections.length === 0) {
    return <p>Chưa có lớp nào mở.</p>;
  }
  const holdColumn: Column<SectionRow> = {
    heading: 'Đăng ký',
    className: 'action',
    cell: ({ section }) => {
      const holdingThis = section.sectionId === holdingSectionId;
      const blocks = holdBlocks(section, chosen, catalog);
      const blocksId = `hold-blocks-${section.sectionId}`;
      return (
        <>
          <button
            type="button"
            aria-label={`${holdingThis ? 'Đang giữ chỗ' : 'Giữ chỗ'} lớp ${section.code}`}
            disabled={section.seatsLeft === 0 || blocks.length > 0 || holdingSectionId !== undefined}
            aria-describedby={blocks.length > 0 ? blocksId : undefined}
            onClick={() => onHold(section)}
          >
            {holdingThis ? 'Đang giữ chỗ…' : 'Giữ chỗ'}
          </button>
          {blocks.length > 0 && (
            <span id={blocksId} className="hold-blocks">
              {blocks.map(describeHoldBlock).join('; ')}
            </span>
          )}
        </>
      );
    },
  };
  return (
    <CardTable
      caption="Các lớp đang mở, xếp theo mã lớp"
      columns={[...sectionColumns, holdColumn]}
      rows={sections.map((section) => ({ section, entry: catalog?.byCode.get(section.code) }))}
      rowKey={({ section }) => section.sectionId}
    />
  );
}

/** An open section with the school's own data on it, if its catalog holds the section and has arrived. */
interface SectionRow {
  readonly section: Section;
  readonly entry: CatalogSection | undefined;
}

const sectionColumns: readonly Column<SectionRow>[] = [
  { heading: 'Mã lớp', className: 'code', cell: ({ section }) => section.code },
  { heading: 'Tên học phần', cell: ({ section }) => section.title },
  { heading: 'Tín chỉ', className: 'number', cell: ({ entry }) => entry?.credits ?? '—' },
  {
    heading: 'Lịch học',
    className: 'meeting-lines',
    cell: ({ entry }) => entry?.meetings.map(describeMeeting).join('\n') ?? '—',
  },
  { heading: 'Giảng viên', className: 'unbroken', cell: ({ entry }) => entry?.lecturer ?? '—' },
  {
    heading: 'Học phí (đồng)',
    className: 'number',
    cell: ({ entry }) => (entry === undefined ? '—' : formatDong(entry.tuition)),
  },
  { heading: 'Còn trống', className: 'number', cell: ({ section }) => <SeatsLeft seats={section.seatsLeft} /> },
  { heading: 'Sĩ số', className: 'number', cell: ({ section }) => section.capacity },
];

// From this many seats down, a section is about to fill up.
const fewSeats = 5;

/** The seats left, or that there are none. Its colour only repeats what the number or the words say. */
function SeatsLeft({ seats }: { readonly seats: number }) {
  if (seats === 0) {
    return <span className="seats seats-none">Hết chỗ</span>;
  }
  return <span className={seats <= fewSeats ? 'seats seats-few' : 'seats'}>{seats}</span>;
}

function describeHoldFailure(error: Error, section: Section): Failure {
  if (isApiError(error, 'SECTION_FULL')) {
    return { kind: 'final', message: `Lớp ${section.code} vừa hết chỗ.` };
  }
  if (isApiError(error, 'SECTION_NOT_FOUND')) {
    return { kind: 'final', message: `Lớp ${section.code} không còn mở.` };
  }
  return describeFailure(error, `Không giữ được chỗ ở lớp ${section.code}`);
}
