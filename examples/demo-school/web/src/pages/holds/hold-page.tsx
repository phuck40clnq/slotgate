import type { StudentHold } from '@slotgate/sdk';
import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { Link, useParams } from 'react-router';
import { formatSecondsLeft, useSecondsLeft } from '../../app/countdown.ts';
import { describeFailure, FailureNotice } from '../../app/failure-notice.tsx';
import { studentHoldsKey } from '../../app/query-keys.ts';
import { useSlotGate } from '../../app/slot-gate.tsx';

/** A seat the student holds, with the time left before it goes back to its section. */
export function HoldPage() {
  const { holdId } = useParams();
  const client = useSlotGate();
  const holds = useQuery({
    queryKey: studentHoldsKey,
    queryFn: ({ signal }) => client.listStudentHolds({ signal }),
  });
  return (
    <section aria-labelledby="hold-heading">
      {(() => {
        switch (holds.status) {
          case 'pending':
            return (
              <>
                <h1 id="hold-heading">Giữ chỗ</h1>
                <p role="status">Đang tải chỗ đã giữ…</p>
              </>
            );
          case 'error':
            return (
              <>
                <h1 id="hold-heading">Giữ chỗ</h1>
                <FailureNotice
                  failure={describeFailure(holds.error, 'Không tải được chỗ đã giữ')}
                  onRetry={() => holds.refetch()}
                />
              </>
            );
          case 'success': {
            const hold = holds.data.holds.find((current) => current.holdId === holdId);
            return hold === undefined ? <MissingHold /> : <HeldSeat hold={hold} />;
          }
          default: {
            const unhandled: never = holds;
            throw new Error(`Unhandled query state ${String(unhandled)}`);
          }
        }
      })()}
      <p>
        <Link to="/">Về danh sách lớp</Link>
      </p>
    </section>
  );
}

function MissingHold() {
  return (
    <>
      <h1 id="hold-heading">Giữ chỗ</h1>
      <p>Không tìm thấy chỗ giữ này: nó đã hết hạn, hoặc không thuộc về bạn. Hãy chọn lại lớp trong danh sách.</p>
    </>
  );
}

function HeldSeat({ hold }: { readonly hold: StudentHold }) {
  return (
    <>
      <h1 id="hold-heading">Giữ chỗ lớp {hold.sectionCode}</h1>
      <p>{hold.sectionTitle}</p>
      {(() => {
        switch (hold.status) {
          case 'HELD':
            return <Countdown expiresAt={hold.expiresAt} />;
          case 'CONFIRMED':
            return <p>Bạn đã đăng ký lớp này.</p>;
          default: {
            const unhandled: never = hold.status;
            throw new Error(`Unhandled hold status ${String(unhandled)}`);
          }
        }
      })()}
    </>
  );
}

function Countdown({ expiresAt }: { readonly expiresAt: string }) {
  const client = useSlotGate();
  const serverNow = useCallback(() => client.serverNow(), [client]);
  const seconds = useSecondsLeft(expiresAt, serverNow);
  if (seconds === 0) {
    return <p role="alert">Hết thời gian giữ chỗ. Nếu lớp còn trống, bạn có thể giữ chỗ lại.</p>;
  }
  return (
    <p className="hold-countdown">
      Chỗ được giữ cho bạn thêm{' '}
      <span role="timer" aria-label="Thời gian giữ chỗ còn lại">
        {formatSecondsLeft(seconds)}
      </span>
      .
    </p>
  );
}
