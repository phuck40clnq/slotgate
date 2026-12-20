import type { StudentHold } from '@slotgate/sdk';
import { useQuery } from '@tanstack/react-query';
import { CardTable, type Column } from '../../app/card-table.tsx';
import {
  describeCatalogFailure,
  formatDong,
  formatSchoolDate,
  type IndexedCatalog,
  useCatalog,
} from '../../app/catalog.ts';
import { describeFailure, FailureNotice } from '../../app/failure-notice.tsx';
import { studentHoldsKey } from '../../app/query-keys.ts';
import type { CatalogSection, Meeting } from '../../app/school-server.ts';
import { useSession } from '../../app/sign-in.tsx';
import { useSlotGate } from '../../app/slot-gate.tsx';

/** The sections the student has registered for, laid out as a printed registration result. */
export function RegistrationResultPage() {
  const client = useSlotGate();
  const holds = useQuery({
    queryKey: studentHoldsKey,
    queryFn: ({ signal }) => client.listStudentHolds({ signal }),
  });
  const catalog = useCatalog();
  return (
    <section aria-labelledby="result-heading">
      <h1 id="result-heading">Kết quả đăng ký</h1>
      <StudentName />
      {/* The clock of Slot Gate dates the result, so that a wrong clock on the computer of the student does not. */}
      {catalog.isSuccess && <p>Ngày xem: {formatSchoolDate(client.serverNow(), catalog.data.timeZone)}</p>}
      {catalog.isError && (
        <FailureNotice failure={describeCatalogFailure(catalog.error)} onRetry={() => catalog.refetch()} />
      )}
      {(() => {
        switch (holds.status) {
          case 'pending':
            return <p role="status">Đang tải kết quả đăng ký…</p>;
          case 'error':
            return (
              <FailureNotice
                failure={describeFailure(holds.error, 'Không tải được kết quả đăng ký')}
                onRetry={() => holds.refetch()}
              />
            );
          case 'success': {
            const registered = holds.data.holds.filter((hold) => hold.status === 'CONFIRMED');
            return registered.length === 0 ? (
              <p>Bạn chưa đăng ký lớp nào.</p>
            ) : (
              <ResultTable registered={registered} catalog={catalog.data} />
            );
          }
          default: {
            const unhandled: never = holds;
            throw new Error(`Unhandled query state ${String(unhandled)}`);
          }
        }
      })()}
    </section>
  );
}

function StudentName() {
  const session = useSession();
  return session.data?.kind === 'signed-in' ? <p>Sinh viên: {session.data.student.displayName}</p> : null;
}

function ResultTable({
  registered,
  catalog,
}: {
  readonly registered: readonly StudentHold[];
  readonly catalog: IndexedCatalog | undefined;
}) {
  const rows = registered.map((hold, index) => ({
    number: index + 1,
    hold,
    entry: catalog?.byCode.get(hold.sectionCode),
  }));
  // A section that the catalog does not hold adds nothing to the totals of the school's data.
  const credits = rows.reduce((sum, { entry }) => sum + (entry?.credits ?? 0), 0);
  const tuition = rows.reduce((sum, { entry }) => sum + (entry?.tuition ?? 0), 0);
  return (
    <CardTable
      caption="Các lớp đã đăng ký, xếp theo mã lớp"
      columns={resultColumns}
      rows={rows}
      rowKey={({ hold }) => hold.holdId}
      total={{
        label: 'Tổng cộng',
        span: 3,
        cells: [
          { heading: 'Tín chỉ', className: 'number', content: catalog === undefined ? '—' : credits },
          {
            heading: 'Học phí (đồng)',
            className: 'number',
            content: catalog === undefined ? '—' : formatDong(tuition),
          },
          { span: 4, content: `${registered.length} lớp` },
        ],
      }}
    />
  );
}

/** A registered section, numbered as in the list, with the school's own data on it if its catalog holds the section. */
interface ResultRow {
  readonly number: number;
  readonly hold: StudentHold;
  readonly entry: CatalogSection | undefined;
}

// The day, the periods and the room of each weekly meeting take one line a meeting, as a printed timetable lists them.
const resultColumns: readonly Column<ResultRow>[] = [
  { heading: 'STT', className: 'number', cell: ({ number }) => number },
  { heading: 'Mã môn học', className: 'unbroken', cell: ({ entry }) => entry?.courseCode ?? '—' },
  { heading: 'Tên học phần', cell: ({ hold }) => hold.sectionTitle },
  { heading: 'Tín chỉ', className: 'number', cell: ({ entry }) => entry?.credits ?? '—' },
  {
    heading: 'Học phí (đồng)',
    className: 'number',
    cell: ({ entry }) => (entry === undefined ? '—' : formatDong(entry.tuition)),
  },
  { heading: 'Mã lớp', className: 'code', cell: ({ hold }) => hold.sectionCode },
  { heading: 'Thứ', className: 'meeting-lines', cell: (row) => meetingLines(row, ({ day }) => day) },
  {
    heading: 'Tiết',
    className: 'meeting-lines',
    cell: (row) => meetingLines(row, ({ firstPeriod, lastPeriod }) => `${firstPeriod}–${lastPeriod}`),
  },
  { heading: 'Giảng đường', className: 'meeting-lines', cell: (row) => meetingLines(row, ({ room }) => room) },
];

function meetingLines({ entry }: ResultRow, describe: (meeting: Meeting) => string | number): string {
  return entry?.meetings.map(describe).join('\n') ?? '—';
}
