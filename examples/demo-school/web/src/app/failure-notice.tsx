import { SlotGateApiError, SlotGateTransportError } from '@slotgate/sdk';
import { SchoolServerError } from './school-server.ts';
import { useSignOut } from './sign-in.tsx';

/** What went wrong, in the words of the page, and what the student can do about it. */
export type Failure =
  | { readonly kind: 'ticket-rejected'; readonly message: string }
  | { readonly kind: 'retryable'; readonly message: string }
  | { readonly kind: 'final'; readonly message: string };

/**
 * Explains a failed call to Slot Gate, or to the demo school server for its ticket, where `failed` says what did not
 * happen, such as "Không tải được …".
 */
export function describeFailure(error: unknown, failed: string): Failure {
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
    return { kind: 'retryable', message: `${failed} (mã lỗi ${error.code}).` };
  }
  return { kind: 'retryable', message: `${failed}.` };
}

/** Whether Slot Gate answered with the error `code`. */
export function isApiError(error: unknown, code: string): boolean {
  return error instanceof SlotGateApiError && error.code === code;
}

export function FailureNotice({ failure, onRetry }: { readonly failure: Failure; readonly onRetry: () => void }) {
  const signOut = useSignOut();
  return (
    <div role="alert" className="load-failure">
      <p>{failure.message}</p>
      {(() => {
        switch (failure.kind) {
          case 'ticket-rejected':
            return (
              <button type="button" onClick={signOut}>
                Đăng nhập lại
              </button>
            );
          case 'retryable':
            return (
              <button type="button" onClick={onRetry}>
                Thử lại
              </button>
            );
          case 'final':
            return null;
          default: {
            const unhandled: never = failure;
            throw new Error(`Unhandled failure ${String(unhandled)}`);
          }
        }
      })()}
    </div>
  );
}
