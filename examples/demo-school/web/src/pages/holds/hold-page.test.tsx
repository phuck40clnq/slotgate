import { SlotGateApiError, SlotGateTransportError, type StudentHold } from '@slotgate/sdk';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSlotGateClient } from '../../testing/fake-slot-gate-client.ts';
import { anErrorBody, aStudentHold, studentHoldList } from '../../testing/fixtures.ts';
import { renderRoutes } from '../../testing/render-page.tsx';

const holdPath = `/holds/${aStudentHold().holdId}`;

function clientListing(...holds: StudentHold[]): FakeSlotGateClient {
  const client = new FakeSlotGateClient();
  client.listsStudentHolds(studentHoldList(...holds));
  return client;
}

describe('HoldPage', () => {
  beforeEach(() => {
    // Only the countdown's interval is fake; queries and Testing Library keep their real timeouts.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('names the section that the seat is held in', async () => {
    renderRoutes(holdPath, { client: clientListing(aStudentHold()) });

    expect(await screen.findByRole('heading', { name: 'Giữ chỗ lớp SIM101 1' })).toBeDefined();
  });

  it('starts the countdown from the whole hold period', async () => {
    renderRoutes(holdPath, { client: clientListing(aStudentHold()) });

    expect((await screen.findByRole('timer')).textContent).toBe('5:00');
  });

  it('counts down by the clock of Slot Gate', async () => {
    const client = clientListing(aStudentHold());
    renderRoutes(holdPath, { client });
    await screen.findByRole('timer');
    client.setServerTime('2026-11-27T10:03:20.000Z');

    act(() => vi.advanceTimersByTime(1000));

    expect(screen.getByRole('timer').textContent).toBe('1:40');
  });

  it('says that the hold has expired once no time is left', async () => {
    const client = clientListing(aStudentHold());
    renderRoutes(holdPath, { client });
    await screen.findByRole('timer');
    client.setServerTime('2026-11-27T10:05:00.000Z');

    act(() => vi.advanceTimersByTime(1000));

    expect(screen.getByRole('alert').textContent).toBe(
      'Hết thời gian giữ chỗ. Nếu lớp còn trống, bạn có thể giữ chỗ lại.',
    );
  });

  it('shows a hold that the student has already confirmed as registered', async () => {
    renderRoutes(holdPath, { client: clientListing(aStudentHold({ status: 'CONFIRMED' })) });

    expect(await screen.findByText('Bạn đã đăng ký lớp này.')).toBeDefined();
  });

  it('asks to choose the section again when the hold is not among the current holds', async () => {
    renderRoutes(holdPath, { client: clientListing(aStudentHold({ holdId: '0d9c8b7a-6f5e-4d3c-8b2a-1f0e9d8c7b6a' })) });

    expect(
      await screen.findByText(
        'Không tìm thấy chỗ giữ này: nó đã hết hạn, hoặc không thuộc về bạn. Hãy chọn lại lớp trong danh sách.',
      ),
    ).toBeDefined();
  });

  it('shows a loading status until the holds arrive', async () => {
    const client = new FakeSlotGateClient();
    client.studentHoldsStayPending();

    renderRoutes(holdPath, { client });

    // The sign-in check answers first, then the holds never do.
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Đang tải chỗ đã giữ…'));
  });

  it('names the page while the holds load', async () => {
    const client = new FakeSlotGateClient();
    client.studentHoldsStayPending();

    renderRoutes(holdPath, { client });

    expect(await screen.findByRole('region', { name: 'Giữ chỗ' })).toBeDefined();
  });

  it('explains a failure to read the holds', async () => {
    const client = new FakeSlotGateClient();
    client.failsToListHoldsWith(new SlotGateApiError(503, anErrorBody('GATEWAY_503')));

    renderRoutes(holdPath, { client });

    expect((await screen.findByRole('alert')).textContent).toContain('Không tải được chỗ đã giữ (mã lỗi GATEWAY_503).');
  });

  it('reads the holds again on a retry once Slot Gate answers', async () => {
    const client = new FakeSlotGateClient();
    client.failsToListHoldsWith(new SlotGateTransportError('SDK_NETWORK_FAILURE', 'Simulated', {}));
    client.listsStudentHolds(studentHoldList(aStudentHold()));
    renderRoutes(holdPath, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByRole('timer')).toBeDefined();
  });
});
