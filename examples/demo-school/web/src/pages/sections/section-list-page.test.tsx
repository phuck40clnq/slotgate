import { SlotGateApiError, SlotGateTransportError } from '@slotgate/sdk';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RequireDevTicket } from '../../app/dev-ticket.tsx';
import { FakeSlotGateClient } from '../../testing/fake-slot-gate-client.ts';
import { anErrorBody, aSection, sectionList } from '../../testing/fixtures.ts';
import { renderPage } from '../../testing/render-page.tsx';
import { SectionListPage } from './section-list-page.tsx';

describe('SectionListPage', () => {
  it('lists each section with its code, title, seats left and capacity', async () => {
    const client = new FakeSlotGateClient();
    client.listsSections(sectionList(aSection({ code: 'SIM101 1', title: 'Nhập môn lập trình' })));

    renderPage(<SectionListPage />, { client });

    expect(await screen.findByRole('row', { name: 'SIM101 1 Nhập môn lập trình 42 60' })).toBeDefined();
  });

  it('marks a section without seats left as full', async () => {
    const client = new FakeSlotGateClient();
    client.listsSections(sectionList(aSection({ code: 'SIM102 1', title: 'Cấu trúc dữ liệu', seatsLeft: 0 })));

    renderPage(<SectionListPage />, { client });

    expect(await screen.findByRole('row', { name: 'SIM102 1 Cấu trúc dữ liệu Hết chỗ 60' })).toBeDefined();
  });

  it('says so when no section is open', async () => {
    const client = new FakeSlotGateClient();
    client.listsSections(sectionList());

    renderPage(<SectionListPage />, { client });

    expect(await screen.findByText('Chưa có lớp nào mở.')).toBeDefined();
  });

  it('shows a loading status until the list arrives', () => {
    const client = new FakeSlotGateClient();
    client.staysPending();

    renderPage(<SectionListPage />, { client });

    expect(screen.getByRole('status').textContent).toBe('Đang tải danh sách lớp…');
  });

  it.each([
    ['a rejected ticket', new SlotGateApiError(401, anErrorBody('GATEWAY_401')), 'Vé không hợp lệ hoặc đã hết hạn.'],
    [
      'a network failure',
      new SlotGateTransportError('SDK_NETWORK_FAILURE', 'Simulated', {}),
      'Không kết nối được Slot Gate. Kiểm tra mạng rồi thử lại.',
    ],
    [
      'an error behind the gateway',
      new SlotGateApiError(503, anErrorBody('GATEWAY_503')),
      'Không tải được danh sách lớp (mã lỗi GATEWAY_503).',
    ],
    [
      'an unreadable response',
      new SlotGateTransportError('SDK_UNREADABLE_RESPONSE', 'Simulated', { status: 502 }),
      'Không tải được danh sách lớp (mã lỗi SDK_UNREADABLE_RESPONSE).',
    ],
    ['an error outside the SDK', new Error('Simulated'), 'Không tải được danh sách lớp.'],
  ])('explains %s', async (_case, error, message) => {
    const client = new FakeSlotGateClient();
    client.failsWith(error);

    renderPage(<SectionListPage />, { client });

    expect((await screen.findByRole('alert')).textContent).toContain(message);
  });

  it('asks for another ticket when the gateway rejects the ticket', async () => {
    const client = new FakeSlotGateClient();
    client.failsWith(new SlotGateApiError(401, anErrorBody('GATEWAY_401')));
    renderPage(
      <RequireDevTicket>
        <SectionListPage />
      </RequireDevTicket>,
      { client },
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Nhập vé khác' }));

    expect(screen.getByRole('heading', { name: 'Vé thử' })).toBeDefined();
  });

  it('lists the sections after a retry once Slot Gate answers again', async () => {
    const client = new FakeSlotGateClient();
    client.failsWith(new SlotGateTransportError('SDK_NETWORK_FAILURE', 'Simulated', {}));
    client.listsSections(sectionList(aSection()));
    renderPage(<SectionListPage />, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByRole('table')).toBeDefined();
  });
});
