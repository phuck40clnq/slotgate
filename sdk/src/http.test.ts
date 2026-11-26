import { describe, expect, it, onTestFinished } from 'vitest';
import { readJson } from './http.ts';
import { endingWith, json, startFakeGateway } from './testing/fake-gateway.ts';
import { aSectionList } from './testing/fixtures.ts';

describe('readJson', () => {
  it('rejects with the reason of a signal aborted while the body arrives', async () => {
    const gateway = await startFakeGateway(endingWith('stalled', json(200, aSectionList())));
    onTestFinished(() => gateway.close());
    const controller = new AbortController();
    const response = await fetch(gateway.baseUrl, { signal: controller.signal });
    const body = readJson(response, controller.signal);

    controller.abort();

    await expect(body).rejects.toMatchObject({ name: 'AbortError' });
  });
});
