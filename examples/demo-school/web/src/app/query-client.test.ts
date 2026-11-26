import { SlotGateApiError, SlotGateTransportError } from '@slotgate/sdk';
import { describe, expect, it } from 'vitest';
import { anErrorBody } from '../testing/fixtures.ts';
import { shouldRetry } from './query-client.ts';

const networkFailure = new SlotGateTransportError('SDK_NETWORK_FAILURE', 'Simulated', {});

describe('shouldRetry', () => {
  it.each([
    ['a network failure', 0, networkFailure, true],
    ['a network failure after two failures', 2, networkFailure, false],
    ['an error behind the gateway', 1, new SlotGateApiError(503, anErrorBody('GATEWAY_503')), true],
    ['a rejected ticket', 0, new SlotGateApiError(401, anErrorBody('GATEWAY_401')), false],
    ['an unreadable response', 0, new SlotGateTransportError('SDK_UNREADABLE_RESPONSE', 'Simulated', {}), false],
    ['an error outside the SDK', 0, new Error('Simulated'), false],
  ])('decides whether to retry %s', (_case, failureCount, error, expected) => {
    const retry = shouldRetry(failureCount, error);

    expect(retry).toBe(expected);
  });
});
