import type { components } from './generated/seat-inventory.ts';

/** The error body that every Slot Gate error response carries. */
export type ErrorResponse = components['schemas']['ErrorResponse'];

/** An error response from Slot Gate, with its HTTP status and the stable code of the error contract. */
export class SlotGateApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly traceId: string;

  constructor(status: number, body: ErrorResponse) {
    super(body.message);
    this.name = 'SlotGateApiError';
    this.status = status;
    this.code = body.code;
    this.traceId = body.traceId;
  }
}

/** The codes of the SDK itself, which never collide with the codes Slot Gate returns. */
export type TransportErrorCode = 'SDK_NETWORK_FAILURE' | 'SDK_UNREADABLE_RESPONSE';

/** A call that got no readable answer from Slot Gate: the network failed, or the response broke the contract. */
export class SlotGateTransportError extends Error {
  readonly code: TransportErrorCode;
  readonly status: number | undefined;

  constructor(
    code: TransportErrorCode,
    message: string,
    details: { readonly status?: number; readonly cause?: unknown },
  ) {
    super(message, { cause: details.cause });
    this.name = 'SlotGateTransportError';
    this.code = code;
    this.status = details.status;
  }
}
