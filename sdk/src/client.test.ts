import { describe, expect, it, onTestFinished } from 'vitest';
import { createSlotGateClient } from './client.ts';
import { SlotGateApiError, SlotGateTransportError } from './errors.ts';
import {
  type CannedResponse,
  endingWith,
  type FakeGateway,
  json,
  startFakeGateway,
  text,
} from './testing/fake-gateway.ts';
import { anErrorBody, aSectionList } from './testing/fixtures.ts';

const getTicket = async () => 'ticket-1';

async function gatewayAnswering(response: CannedResponse): Promise<FakeGateway> {
  const gateway = await startFakeGateway(response);
  onTestFinished(() => gateway.close());
  return gateway;
}

describe('listSections', () => {
  it('returns the sections the gateway lists', async () => {
    const gateway = await gatewayAnswering(json(200, aSectionList()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const sections = await client.listSections();

    expect(sections).toEqual(aSectionList());
  });

  it('sends the ticket as a bearer token to the path of the gateway', async () => {
    const gateway = await gatewayAnswering(json(200, aSectionList()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    await client.listSections();

    expect(gateway.requests).toMatchObject([
      { method: 'GET', path: '/api/seat-inventory/sections', headers: { authorization: 'Bearer ticket-1' } },
    ]);
  });

  it('never sends the identity header that only the gateway sets', async () => {
    const gateway = await gatewayAnswering(json(200, aSectionList()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    await client.listSections();

    expect(gateway.requests[0]?.headers).not.toHaveProperty('x-internal-user-id');
  });

  it('keeps the path prefix of the base URL', async () => {
    const gateway = await gatewayAnswering(json(200, aSectionList()));
    const client = createSlotGateClient({ baseUrl: `${gateway.baseUrl}/slot-gate`, getTicket });

    await client.listSections();

    expect(gateway.requests).toMatchObject([{ path: '/slot-gate/api/seat-inventory/sections' }]);
  });

  it('rejects with the status, code and trace of an error response', async () => {
    const gateway = await gatewayAnswering(json(401, anErrorBody('GATEWAY_401')));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const failure = client.listSections();

    await expect(failure).rejects.toBeInstanceOf(SlotGateApiError);
    await expect(failure).rejects.toMatchObject({ status: 401, code: 'GATEWAY_401', traceId: 'trace-1' });
  });

  it.each([
    ['an error page that is not JSON', text(502, '<h1>Bad gateway</h1>'), 502],
    ['a JSON error without the fields of the error contract', json(500, { error: 'boom' }), 500],
    ['an error body that is JSON null', json(503, null), 503],
    ['a success body that is not JSON', text(200, 'ok'), 200],
  ])('rejects %s as unreadable', async (_case, response, status) => {
    const gateway = await gatewayAnswering(response);
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const failure = client.listSections();

    await expect(failure).rejects.toBeInstanceOf(SlotGateTransportError);
    await expect(failure).rejects.toMatchObject({ code: 'SDK_UNREADABLE_RESPONSE', status });
  });

  it('rejects with a network failure when nothing answers at the base URL', async () => {
    const gateway = await startFakeGateway(json(200, aSectionList()));
    await gateway.close();
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const failure = client.listSections();

    await expect(failure).rejects.toBeInstanceOf(SlotGateTransportError);
    await expect(failure).rejects.toMatchObject({ code: 'SDK_NETWORK_FAILURE', status: undefined });
  });

  it('rejects with a network failure when the connection closes in the middle of the body', async () => {
    const gateway = await gatewayAnswering(endingWith('connection-cut', json(200, aSectionList())));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const failure = client.listSections();

    await expect(failure).rejects.toBeInstanceOf(SlotGateTransportError);
    await expect(failure).rejects.toMatchObject({ code: 'SDK_NETWORK_FAILURE', status: 200 });
  });

  it('lets an aborted call reject with the reason of its signal', async () => {
    const gateway = await gatewayAnswering(json(200, aSectionList()));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });

    const failure = client.listSections({ signal: AbortSignal.abort() });

    await expect(failure).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('lets a call aborted while the gateway is still answering reject with the reason of its signal', async () => {
    const gateway = await gatewayAnswering(endingWith('stalled', json(200, aSectionList())));
    const client = createSlotGateClient({ baseUrl: gateway.baseUrl, getTicket });
    const controller = new AbortController();
    const failure = client.listSections({ signal: controller.signal });
    await gateway.partBodySent;

    controller.abort();

    await expect(failure).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('lets a failing getTicket reject with its own error', async () => {
    const gateway = await gatewayAnswering(json(200, aSectionList()));
    const client = createSlotGateClient({
      baseUrl: gateway.baseUrl,
      getTicket: async () => Promise.reject(new Error('The school server is down')),
    });

    const failure = client.listSections();

    await expect(failure).rejects.toThrow('The school server is down');
  });
});

describe('createSlotGateClient', () => {
  it('rejects a base URL that is not http or https', () => {
    const create = () => createSlotGateClient({ baseUrl: 'ftp://gateway.example.edu', getTicket });

    expect(create).toThrow(TypeError);
  });
});
