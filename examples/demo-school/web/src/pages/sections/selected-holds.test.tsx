import { SlotGateApiError, SlotGateTransportError, type StudentHold } from '@slotgate/sdk';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSlotGateClient } from '../../testing/fake-slot-gate-client.ts';
import { aHold, anErrorBody, aStudentHold, studentHoldList } from '../../testing/fixtures.ts';
import { renderPage } from '../../testing/render-page.tsx';
import { SelectedHolds } from './selected-holds.tsx';

/** A seat held two minutes before `aStudentHold`, so it expires first. */
const soonerHold = aStudentHold({
  holdId: '0d9c8b7a-6f5e-4d3c-8b2a-1f0e9d8c7b6a',
  sectionId: '7a2d3c0f-4e5b-4d9f-8b62-3f8e1c7d5a24',
  sectionCode: 'SIM102 1',
  sectionTitle: 'Cấu trúc dữ liệu',
  heldAt: '2026-11-27T09:58:00Z',
  expiresAt: '2026-11-27T10:03:00Z',
});

const registeredHold = aStudentHold({
  holdId: '5e4d3c2b-1a0f-4e9d-8c7b-6a5f4e3d2c1b',
  sectionId: '8b3e4d1a-5f6c-4e0a-9c73-4a9f2d8e6b35',
  sectionCode: 'SIM100 1',
  sectionTitle: 'Giải tích',
  status: 'CONFIRMED',
});

function clientListing(...holds: StudentHold[]): FakeSlotGateClient {
  const client = new FakeSlotGateClient();
  client.listsStudentHolds(studentHoldList(...holds));
  return client;
}

function sectionCodesInOrder(): (string | null | undefined)[] {
  const [, ...bodyRows] = within(screen.getByRole('table')).getAllByRole('row');
  return bodyRows.map((row) => within(row).getAllByRole('cell')[0]?.textContent);
}

function outcomes(): (string | null)[] {
  return within(screen.getByRole('list', { name: 'Kết quả xác nhận' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent);
}

describe('SelectedHolds', () => {
  beforeEach(() => {
    // Only the countdown's interval is fake; queries and Testing Library keep their real timeouts.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('lists each chosen section with its status, and the time left on a held seat', async () => {
    renderPage(<SelectedHolds />, { client: clientListing(registeredHold, aStudentHold()) });

    expect(await screen.findByRole('row', { name: 'SIM101 1 Nhập môn lập trình Đang giữ 5:00' })).toBeDefined();
    expect(screen.getByRole('row', { name: 'SIM100 1 Giải tích Đã đăng ký' })).toBeDefined();
  });

  it('counts the credits of the chosen sections that the catalog of the school holds', async () => {
    renderPage(<SelectedHolds />, { client: clientListing(registeredHold, aStudentHold()) });

    expect(await screen.findByText('Đã chọn 3 tín chỉ.')).toBeDefined();
  });

  it('puts the held seat that expires soonest first and says so, and registered seats last', async () => {
    renderPage(<SelectedHolds />, { client: clientListing(registeredHold, aStudentHold(), soonerHold) });
    await screen.findByRole('table');

    expect(sectionCodesInOrder()).toEqual(['SIM102 1', 'SIM101 1', 'SIM100 1']);
    expect(
      screen.getByRole('row', { name: 'SIM102 1 Cấu trúc dữ liệu Đang giữ, hết hạn sớm nhất 3:00' }),
    ).toBeDefined();
    expect(screen.getByRole('row', { name: 'SIM101 1 Nhập môn lập trình Đang giữ 5:00' })).toBeDefined();
  });

  it('says so when no section is chosen', async () => {
    renderPage(<SelectedHolds />, { client: clientListing() });

    expect(await screen.findByText('Bạn chưa chọn lớp nào.')).toBeDefined();
  });

  it('counts down by the clock of Slot Gate', async () => {
    const client = clientListing(aStudentHold());
    renderPage(<SelectedHolds />, { client });
    await screen.findByRole('timer');
    client.setServerTime('2026-11-27T10:03:20.000Z');

    act(() => vi.advanceTimersByTime(1000));

    expect(screen.getByRole('timer').textContent).toBe('1:40');
  });

  it('says that the time is up once none is left', async () => {
    const client = clientListing(aStudentHold());
    renderPage(<SelectedHolds />, { client });
    await screen.findByRole('timer');
    client.setServerTime('2026-11-27T10:05:00.000Z');

    act(() => vi.advanceTimersByTime(1000));

    expect(screen.getByRole('row', { name: 'SIM101 1 Nhập môn lập trình Đang giữ Hết thời gian' })).toBeDefined();
  });

  it('shows a loading status until the holds arrive', () => {
    const client = new FakeSlotGateClient();
    client.studentHoldsStayPending();

    renderPage(<SelectedHolds />, { client });

    expect(screen.getByRole('status').textContent).toBe('Đang tải các lớp đã chọn…');
  });

  it('explains a failure to read the holds', async () => {
    const client = new FakeSlotGateClient();
    client.failsToListHoldsWith(new SlotGateApiError(503, anErrorBody('GATEWAY_503')));

    renderPage(<SelectedHolds />, { client });

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Không tải được các lớp đã chọn (mã lỗi GATEWAY_503).',
    );
  });

  it('reads the holds again on a retry once Slot Gate answers', async () => {
    const client = new FakeSlotGateClient();
    client.failsToListHoldsWith(new SlotGateTransportError('SDK_NETWORK_FAILURE', 'Simulated', {}));
    client.listsStudentHolds(studentHoldList(aStudentHold()));
    renderPage(<SelectedHolds />, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByRole('timer')).toBeDefined();
  });
});

describe('SelectedHolds, confirming', () => {
  it('confirms every held seat, the soonest to expire first, and says each is registered', async () => {
    const client = clientListing(registeredHold, aStudentHold(), soonerHold);
    client.confirmsHold(aHold({ status: 'CONFIRMED' }));
    client.confirmsHold(aHold({ status: 'CONFIRMED' }));
    client.listsStudentHolds(studentHoldList(registeredHold));
    renderPage(<SelectedHolds />, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận đăng ký' }));

    await screen.findByRole('list', { name: 'Kết quả xác nhận' });
    expect(outcomes()).toEqual(['Lớp SIM102 1: Đã đăng ký.', 'Lớp SIM101 1: Đã đăng ký.']);
    expect(client.confirmedHolds).toEqual([soonerHold.holdId, aStudentHold().holdId]);
  });

  it.each([
    [
      'a hold that expired first',
      new SlotGateApiError(409, anErrorBody('HOLD_EXPIRED')),
      'Hết thời gian giữ chỗ nên chưa đăng ký được. Nếu lớp còn trống, hãy giữ chỗ lại.',
    ],
    [
      'a hold that is gone',
      new SlotGateApiError(404, anErrorBody('HOLD_NOT_FOUND')),
      'Không còn chỗ giữ này. Nếu lớp còn trống, hãy giữ chỗ lại.',
    ],
    [
      'an error behind the gateway',
      new SlotGateApiError(503, anErrorBody('GATEWAY_503')),
      'Chưa xác nhận được (mã lỗi GATEWAY_503).',
    ],
    [
      'a network failure',
      new SlotGateTransportError('SDK_NETWORK_FAILURE', 'Simulated', {}),
      'Không kết nối được Slot Gate. Kiểm tra mạng rồi thử lại.',
    ],
  ])('reports %s on its own section and still registers the others', async (_case, error, message) => {
    const client = clientListing(aStudentHold(), soonerHold);
    client.failsToConfirmWith(error);
    client.confirmsHold(aHold({ status: 'CONFIRMED' }));
    client.listsStudentHolds(studentHoldList(aStudentHold({ status: 'CONFIRMED' })));
    renderPage(<SelectedHolds />, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận đăng ký' }));

    await screen.findByRole('list', { name: 'Kết quả xác nhận' });
    expect(outcomes()).toEqual([`Lớp SIM102 1: ${message}`, 'Lớp SIM101 1: Đã đăng ký.']);
  });

  it('reads the chosen sections again once confirmed, so a registered seat shows as registered', async () => {
    const client = clientListing(aStudentHold());
    client.confirmsHold(aHold({ status: 'CONFIRMED' }));
    client.listsStudentHolds(studentHoldList(aStudentHold({ status: 'CONFIRMED' })));
    renderPage(<SelectedHolds />, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận đăng ký' }));

    expect(await screen.findByRole('row', { name: 'SIM101 1 Nhập môn lập trình Đã đăng ký' })).toBeDefined();
  });

  it('offers no confirmation when every chosen seat is registered', async () => {
    renderPage(<SelectedHolds />, { client: clientListing(registeredHold) });

    expect((await screen.findByRole('button', { name: 'Xác nhận đăng ký' })).hasAttribute('disabled')).toBe(true);
  });

  it('lets no second confirmation start while one is on its way', async () => {
    const client = clientListing(aStudentHold());
    client.confirmStaysPending();
    renderPage(<SelectedHolds />, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận đăng ký' }));

    expect((await screen.findByRole('button', { name: 'Đang xác nhận…' })).hasAttribute('disabled')).toBe(true);
  });
});
