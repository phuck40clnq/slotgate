import { describeCatalogFailure, formatDong, totalsOf, useCatalog } from '../../app/catalog.ts';
import { describeFailure, FailureNotice } from '../../app/failure-notice.tsx';
import { useSession } from '../../app/sign-in.tsx';
import { useStudentHolds } from '../../app/student-holds.ts';

/** Who the student is to the school, and what their registered sections add up to. Dashes stand for what is missing. */
export function ProfilePage() {
  const session = useSession();
  const holds = useStudentHolds();
  const catalog = useCatalog();
  const registered = holds.data?.holds.filter((hold) => hold.status === 'CONFIRMED');
  const round = catalog.data?.credits;
  const totals = registered && catalog.data && totalsOf(registered, catalog.data);
  return (
    <section aria-labelledby="profile-heading">
      <h1 id="profile-heading">Hồ sơ</h1>
      {holds.isPending && <p role="status">Đang tải các lớp đã đăng ký…</p>}
      {holds.isError && (
        <FailureNotice
          failure={describeFailure(holds.error, 'Không tải được các lớp đã đăng ký')}
          onRetry={() => holds.refetch()}
        />
      )}
      {catalog.isError && (
        <FailureNotice failure={describeCatalogFailure(catalog.error)} onRetry={() => catalog.refetch()} />
      )}
      <dl className="profile">
        <div>
          <dt>Họ tên</dt>
          <dd>{session.data?.kind === 'signed-in' ? session.data.student.displayName : '—'}</dd>
        </div>
        <div>
          <dt>Lớp đã đăng ký</dt>
          <dd>{registered ? `${registered.length} lớp` : '—'}</dd>
        </div>
        <div>
          <dt>Tổng tín chỉ</dt>
          <dd>{totals && round ? `${totals.credits} (đợt này từ ${round.min} đến ${round.max})` : '—'}</dd>
        </div>
        <div>
          <dt>Tổng học phí</dt>
          <dd>{totals ? `${formatDong(totals.tuition)} đồng` : '—'}</dd>
        </div>
      </dl>
    </section>
  );
}
