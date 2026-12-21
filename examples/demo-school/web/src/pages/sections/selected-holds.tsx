import type { SlotGateClient, StudentHold } from '@slotgate/sdk';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { CardTable, type Column } from '../../app/card-table.tsx';
import { useCatalog } from '../../app/catalog.ts';
import { formatSecondsLeft, useSecondsLeft } from '../../app/countdown.ts';
import { describeFailure, FailureNotice, isApiError } from '../../app/failure-notice.tsx';
import { sectionsKey, studentHoldsKey } from '../../app/query-keys.ts';
import { chosenCredits } from '../../app/registration-rules.ts';
import { useSlotGate } from '../../app/slot-gate.tsx';
import { useStudentHolds } from '../../app/student-holds.ts';

/** How confirming one held seat ended, in the words of the page. */
interface ConfirmOutcome {
  readonly hold: StudentHold;
  readonly message: string;
  /** Whether the student no longer holds the seat, so that the section has it to offer again. */
  readonly isSeatLost: boolean;
}

/** The sections the student has chosen, with one button that confirms every seat still held. */
export function SelectedHolds() {
  const holds = useStudentHolds();
  const catalog = useCatalog();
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
                {catalog.isSuccess && <p>Đã chọn {chosenCredits(chosen, catalog.data)} tín chỉ.</p>}
                <button
                  type="button"
                  className="confirm"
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
    onSuccess: async (outcomes) => {
      // The page took a lost seat off its section, which may show no seats left although it has one again.
      if (outcomes.some(({ isSeatLost }) => isSeatLost)) {
        await queryClient.invalidateQueries({ queryKey: sectionsKey });
      }
      // Registered seats change their status, and expired ones leave the list.
      await queryClient.invalidateQueries({ queryKey: studentHoldsKey });
    },
  });
}

async function confirmHold(client: SlotGateClient, hold: StudentHold): Promise<ConfirmOutcome> {
  try {
    await client.confirmSeatHold(hold.sectionId, hold.holdId);
    return { hold, message: 'Đã đăng ký.', isSeatLost: false };
  } catch (error) {
    const isSeatLost = isApiError(error, 'HOLD_EXPIRED') || isApiError(error, 'HOLD_NOT_FOUND');
    return { hold, message: describeConfirmFailure(error), isSeatLost };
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

/** A chosen section, and whether its seat is the one among several that expires first. */
interface ChosenRow {
  readonly hold: StudentHold;
  readonly soonest: boolean;
}

const chosenColumns: readonly Column<ChosenRow>[] = [
  { heading: 'Mã lớp', className: 'code', cell: ({ hold }) => hold.sectionCode },
  { heading: 'Tên học phần', cell: ({ hold }) => hold.sectionTitle },
  { heading: 'Trạng thái', cell: describeStatus },
  {
    heading: 'Còn lại',
    cell: ({ hold }) => (hold.status === 'HELD' ? <Countdown expiresAt={hold.expiresAt} /> : undefined),
  },
];

function SelectedTable({ holds }: { readonly holds: readonly StudentHold[] }) {
  // Among several held seats the first row expires soonest; with one, there is nothing to compare.
  const marksSoonest = holds.filter((hold) => hold.status === 'HELD').length > 1;
  return (
    <CardTable
      caption="Lớp đang giữ chỗ xếp trước, lớp sắp hết hạn nhất ở trên cùng"
      columns={chosenColumns}
      rows={holds.map((hold, index) => ({ hold, soonest: marksSoonest && index === 0 }))}
      rowKey={({ hold }) => hold.holdId}
      rowClassName={({ soonest }) => (soonest ? 'hold-soonest' : undefined)}
    />
  );
}

function describeStatus({ hold, soonest }: ChosenRow): string {
  switch (hold.status) {
    case 'HELD':
      return soonest ? 'Đang giữ, hết hạn sớm nhất' : 'Đang giữ';
    case 'CONFIRMED':
      return 'Đã đăng ký';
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
