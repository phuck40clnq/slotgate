import type { StudentHold } from '@slotgate/sdk';
import { useQuery } from '@tanstack/react-query';
import {
  describeCatalogFailure,
  formatDong,
  formatSchoolDate,
  type IndexedCatalog,
  useCatalog,
} from '../../app/catalog.ts';
import { describeFailure, FailureNotice } from '../../app/failure-notice.tsx';
import { studentHoldsKey } from '../../app/query-keys.ts';
import type { Meeting } from '../../app/school-server.ts';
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
  const rows = registered.map((hold) => ({ hold, entry: catalog?.byCode.get(hold.sectionCode) }));
  // A section that the catalog does not hold adds nothing to the totals of the school's data.
  const credits = rows.reduce((sum, { entry }) => sum + (entry?.credits ?? 0), 0);
  const tuition = rows.reduce((sum, { entry }) => sum + (entry?.tuition ?? 0), 0);
  return (
    <table className="section-table">
      <caption>Các lớp đã đăng ký, xếp theo mã lớp</caption>
      <thead>
        <tr>
          <th scope="col">STT</th>
          <th scope="col">Mã môn học</th>
          <th scope="col">Tên học phần</th>
          <th scope="col">Tín chỉ</th>
          <th scope="col">Học phí (đồng)</th>
          <th scope="col">Mã lớp</th>
          <th scope="col">Thứ</th>
          <th scope="col">Tiết</th>
          <th scope="col">Giảng đường</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ hold, entry }, index) => (
          <tr key={hold.holdId}>
            <td>{index + 1}</td>
            <td>{entry?.courseCode ?? '—'}</td>
            <td>{hold.sectionTitle}</td>
            <td>{entry?.credits ?? '—'}</td>
            <td>{entry === undefined ? '—' : formatDong(entry.tuition)}</td>
            <td>{hold.sectionCode}</td>
            <MeetingCells meetings={entry?.meetings} />
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row" colSpan={3}>
            Tổng cộng
          </th>
          <td>{catalog === undefined ? '—' : credits}</td>
          <td>{catalog === undefined ? '—' : formatDong(tuition)}</td>
          <td colSpan={4}>{registered.length} lớp</td>
        </tr>
      </tfoot>
    </table>
  );
}

/** The day, the periods and the room of each weekly meeting, one meeting a line, as a printed timetable lists them. */
function MeetingCells({ meetings }: { readonly meetings: readonly Meeting[] | undefined }) {
  if (meetings === undefined) {
    return (
      <>
        <td>—</td>
        <td>—</td>
        <td>—</td>
      </>
    );
  }
  return (
    <>
      <td className="meeting-lines">{meetings.map((meeting) => meeting.day).join('\n')}</td>
      <td className="meeting-lines">
        {meetings.map((meeting) => `${meeting.firstPeriod}–${meeting.lastPeriod}`).join('\n')}
      </td>
      <td className="meeting-lines">{meetings.map((meeting) => meeting.room).join('\n')}</td>
    </>
  );
}
