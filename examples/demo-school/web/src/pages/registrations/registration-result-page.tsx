import type { StudentHold } from '@slotgate/sdk';
import { useQuery } from '@tanstack/react-query';
import { describeFailure, FailureNotice } from '../../app/failure-notice.tsx';
import { studentHoldsKey } from '../../app/query-keys.ts';
import { useSession } from '../../app/sign-in.tsx';
import { useSlotGate } from '../../app/slot-gate.tsx';

/** The sections the student has registered for, laid out as a printed registration result. */
export function RegistrationResultPage() {
  const client = useSlotGate();
  const holds = useQuery({
    queryKey: studentHoldsKey,
    queryFn: ({ signal }) => client.listStudentHolds({ signal }),
  });
  return (
    <section aria-labelledby="result-heading">
      <h1 id="result-heading">Kết quả đăng ký</h1>
      <StudentName />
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
            return registered.length === 0 ? <p>Bạn chưa đăng ký lớp nào.</p> : <ResultTable registered={registered} />;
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

function ResultTable({ registered }: { readonly registered: readonly StudentHold[] }) {
  return (
    <table className="section-table">
      <caption>Các lớp đã đăng ký, xếp theo mã lớp</caption>
      <thead>
        <tr>
          <th scope="col">STT</th>
          <th scope="col">Mã lớp</th>
          <th scope="col">Tên học phần</th>
        </tr>
      </thead>
      <tbody>
        {registered.map((hold, index) => (
          <tr key={hold.holdId}>
            <td>{index + 1}</td>
            <td>{hold.sectionCode}</td>
            <td>{hold.sectionTitle}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row" colSpan={2}>
            Tổng cộng
          </th>
          <td>{registered.length} lớp</td>
        </tr>
      </tfoot>
    </table>
  );
}
