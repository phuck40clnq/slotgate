import { type Section, SlotGateApiError, SlotGateTransportError } from '@slotgate/sdk';
import { useQuery } from '@tanstack/react-query';
import { SchoolServerError } from '../../app/school-server.ts';
import { useSignOut } from '../../app/sign-in.tsx';
import { useSlotGate } from '../../app/slot-gate.tsx';

/** Every open section with its seats left, as the student sees it before holding one. */
export function SectionListPage() {
  const client = useSlotGate();
  const sections = useQuery({
    queryKey: ['sections'],
    queryFn: ({ signal }) => client.listSections({ signal }),
  });
  return (
    <section aria-labelledby="sections-heading">
      <h1 id="sections-heading">Danh sách lớp học phần</h1>
      {(() => {
        switch (sections.status) {
          case 'pending':
            return <p role="status">Đang tải danh sách lớp…</p>;
          case 'error':
            return <LoadFailure error={sections.error} onRetry={() => sections.refetch()} />;
          case 'success':
            return <SectionTable sections={sections.data.sections} />;
          default: {
            const unhandled: never = sections;
            throw new Error(`Unhandled query state ${String(unhandled)}`);
          }
        }
      })()}
    </section>
  );
}

function SectionTable({ sections }: { readonly sections: readonly Section[] }) {
  if (sections.length === 0) {
    return <p>Chưa có lớp nào mở.</p>;
  }
  return (
    <table className="section-table">
      <caption>Các lớp đang mở, xếp theo mã lớp</caption>
      <thead>
        <tr>
          <th scope="col">Mã lớp</th>
          <th scope="col">Tên học phần</th>
          <th scope="col">Còn trống</th>
          <th scope="col">Sĩ số</th>
        </tr>
      </thead>
      <tbody>
        {sections.map((section) => (
          <tr key={section.sectionId}>
            <td>{section.code}</td>
            <td>{section.title}</td>
            <td>{section.seatsLeft === 0 ? 'Hết chỗ' : section.seatsLeft}</td>
            <td>{section.capacity}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type Failure =
  | { readonly kind: 'ticket-rejected'; readonly message: string }
  | { readonly kind: 'retryable'; readonly message: string };

function LoadFailure({ error, onRetry }: { readonly error: Error; readonly onRetry: () => void }) {
  const signOut = useSignOut();
  const failure = describeFailure(error);
  return (
    <div role="alert" className="load-failure">
      <p>{failure.message}</p>
      {failure.kind === 'ticket-rejected' ? (
        <button type="button" onClick={signOut}>
          Đăng nhập lại
        </button>
      ) : (
        <button type="button" onClick={onRetry}>
          Thử lại
        </button>
      )}
    </div>
  );
}

function describeFailure(error: Error): Failure {
  if (error instanceof SchoolServerError) {
    return error.status === 401
      ? { kind: 'ticket-rejected', message: 'Phiên đăng nhập đã hết hạn.' }
      : { kind: 'retryable', message: `Trường Demo chưa cấp được vé Slot Gate cho bạn (mã lỗi ${error.code}).` };
  }
  if (error instanceof SlotGateApiError && error.status === 401) {
    return { kind: 'ticket-rejected', message: 'Vé không hợp lệ hoặc đã hết hạn.' };
  }
  if (error instanceof SlotGateTransportError && error.code === 'SDK_NETWORK_FAILURE') {
    return { kind: 'retryable', message: 'Không kết nối được Slot Gate. Kiểm tra mạng rồi thử lại.' };
  }
  if (error instanceof SlotGateApiError || error instanceof SlotGateTransportError) {
    return { kind: 'retryable', message: `Không tải được danh sách lớp (mã lỗi ${error.code}).` };
  }
  return { kind: 'retryable', message: 'Không tải được danh sách lớp.' };
}
