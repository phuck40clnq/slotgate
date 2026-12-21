import { SlotGateApiError, SlotGateTransportError } from '@slotgate/sdk';
import { QueryClient } from '@tanstack/react-query';

// Few retries, so that retrying browsers do not add much to the opening peak.
const maxRetries = 2;

/** Retries a failure that can pass by itself; an error such as a rejected ticket answers the same every time. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  return failureCount < maxRetries && isTransient(error);
}

/** Whether Slot Gate may answer the same call later: the network or a service failed, not the call itself. */
export function isTransient(error: unknown): boolean {
  if (error instanceof SlotGateTransportError) {
    return error.code === 'SDK_NETWORK_FAILURE';
  }
  return error instanceof SlotGateApiError && error.status >= 500;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: shouldRetry } } });
}
