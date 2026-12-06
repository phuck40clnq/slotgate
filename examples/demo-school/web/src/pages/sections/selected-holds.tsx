import type { SlotGateClient, StudentHold } from '@slotgate/sdk';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { formatSecondsLeft, useSecondsLeft } from '../../app/countdown.ts';
import { describeFailure, FailureNotice, isApiError } from '../../app/failure-notice.tsx';
import { studentHoldsKey } from '../../app/query-keys.ts';
import { useSlotGate } from '../../app/slot-gate.tsx';

/** How confirming one held seat ended, in the words of the page. */
interface ConfirmOutcome {
  readonly hold: StudentHold;
  readonly message: string;
}

/** The sections the student has chosen, with one button that confirms every seat still held. */
export function SelectedHolds() {
  const client = useSlotGate();
  const holds = useQuery({
    queryKey: studentHoldsKey,
    queryFn: ({ signal }) => client.listStudentHolds({ signal }),
  });
  const confirming = useConfirmHolds();
  return (
    <section aria-labelledby="selected-heading">
      <h2 id="selected-heading">Lớp đã chọn</h2>
      {(() => {
        switch (holds.status) {
          case 'pending':
            return <p role="status">Đang tải các lớp đã chọn…</p>;
          case 'error':
            return (
              <FailureNotice
                failure={describeFailure(holds.error, 'Không tải được các lớp đã chọn')}
                onRetry={() => holds.refetch()}
              />
            );
          case 'success': {
            const chosen = inExpiryOrder(holds.data.holds);
            if (chosen.length === 0) {
              return <p>Bạn chưa chọn lớp nào.</p>;
            }
            const held = chosen.filter((hold) => hold.status === 'HELD');
            return (
              <>
                <SelectedTable holds={chosen} />
                <button
                  type="button"
                  disabled={held.length === 0 || confirming.isPending}
                  onClick={() => confirming.mutate(held)}
                >
                  {confirming.isPending ? 'Đang xác nhận…' : 'Xác nhận đăng ký'}
                </button>
              </>
            );
          }
          default: {
            const unhandled: never = holds;
            throw new Error(`Unhandled query state ${String(unhandled)}`);
          }
        }
      })()}
      {confirming.data !== undefined && <ConfirmOutcomes outcomes={confirming.data} />}
    </section>
  );
}

function useConfirmHolds() {
  const client = useSlotGate();
  const queryClient = useQueryClient();
  return useMutation({
    // Each seat is confirmed on its own, so one that fails leaves the others registered. Confirming again returns the
    // confirmed hold, so pressing the button again is a safe retry of the seats still held.
    mutationFn: (held: readonly StudentHold[]) => Promise.all(held.map((hold) => confirmHold(client, hold))),
    // Registered seats change their status, and expired ones leave the list.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: studentHoldsKey }),
  });
}

async function confirmHold(client: SlotGateClient, hold: StudentHold): Promise<ConfirmOutcome> {
  try {
    await client.confirmSeatHold(hold.sectionId, hold.holdId);
    return { hold, message: 'Đã đăng ký.' };
  } catch (error) {
    return { hold, message: describeConfirmFailure(error) };
  }
}

function describeConfirmFailure(error: unknown): string {
  if (isApiError(error, 'HOLD_EXPIRED')) {
    return 'Hết thời gian giữ chỗ nên chưa đăng ký được. Nếu lớp còn trống, hãy giữ chỗ lại.';
  }
  if (isApiError(error, 'HOLD_NOT_FOUND')) {
    return 'Không còn chỗ giữ này. Nếu lớp còn trống, hãy giữ chỗ lại.';
  }
  return describeFailure(error, 'Chưa xác nhận được').message;
}

/** Held seats before registered ones, and the held seat that expires soonest first, since each is held for minutes. */
function inExpiryOrder(holds: readonly StudentHold[]): readonly StudentHold[] {
  const held = holds
    .filter((hold) => hold.status === 'HELD')
    .toSorted((first, second) => Date.parse(first.expiresAt) - Date.parse(second.expiresAt));
  return [...held, ...holds.filter((hold) => hold.status === 'CONFIRMED')];
}

function SelectedTable({ holds }: { readonly holds: readonly StudentHold[] }) {
  // Among several held seats the first row expires soonest; with one, there is nothing to compare.
  const marksSoonest = holds.filter((hold) => hold.status === 'HELD').length > 1;
  return (
    <table className="section-table">
      <caption>Lớp đang giữ chỗ xếp trước, lớp sắp hết hạn nhất ở trên cùng</caption>
      <thead>
        <tr>
          <th scope="col">Mã lớp</th>
          <th scope="col">Tên học phần</th>
          <th scope="col">Trạng thái</th>
          <th scope="col">Còn lại</th>
        </tr>
      </thead>
      <tbody>
        {holds.map((hold, index) => {
          const soonest = marksSoonest && index === 0;
          return (
            <tr key={hold.holdId} className={soonest ? 'hold-soonest' : undefined}>
              <td>{hold.sectionCode}</td>
              <td>{hold.sectionTitle}</td>
              <HoldStatusCells hold={hold} soonest={soonest} />
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function HoldStatusCells({ hold, soonest }: { readonly hold: StudentHold; readonly soonest: boolean }) {
  switch (hold.status) {
    case 'HELD':
      return (
        <>
          <td>{soonest ? 'Đang giữ, hết hạn sớm nhất' : 'Đang giữ'}</td>
          <td>
            <Countdown expiresAt={hold.expiresAt} />
          </td>
        </>
      );
    case 'CONFIRMED':
      return (
        <>
          <td>Đã đăng ký</td>
          <td />
        </>
      );
    default: {
      const unhandled: never = hold.status;
      throw new Error(`Unhandled hold status ${String(unhandled)}`);
    }
  }
}

function Countdown({ expiresAt }: { readonly expiresAt: string }) {
  const client = useSlotGate();
  const serverNow = useCallback(() => client.serverNow(), [client]);
  const seconds = useSecondsLeft(expiresAt, serverNow);
  return seconds === 0 ? 'Hết thời gian' : <span role="timer">{formatSecondsLeft(seconds)}</span>;
}

function ConfirmOutcomes({ outcomes }: { readonly outcomes: readonly ConfirmOutcome[] }) {
  return (
    <div role="status">
      <ul aria-label="Kết quả xác nhận">
        {outcomes.map(({ hold, message }) => (
          <li key={hold.holdId}>
            Lớp {hold.sectionCode}: {message}
          </li>
        ))}
      </ul>
    </div>
  );
}
