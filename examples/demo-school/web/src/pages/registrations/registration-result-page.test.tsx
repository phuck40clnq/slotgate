import { SlotGateApiError, SlotGateTransportError, type StudentHold } from '@slotgate/sdk';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FakeSlotGateClient } from '../../testing/fake-slot-gate-client.ts';
import { anErrorBody, aSection, aStudentHold, sectionList, studentHoldList } from '../../testing/fixtures.ts';
import { renderRoutes } from '../../testing/render-page.tsx';

const resultPath = '/registrations';

const registeredHold = aStudentHold({ status: 'CONFIRMED' });

const secondRegisteredHold = aStudentHold({
  holdId: '0d9c8b7a-6f5e-4d3c-8b2a-1f0e9d8c7b6a',
  sectionId: '7a2d3c0f-4e5b-4d9f-8b62-3f8e1c7d5a24',
  sectionCode: 'SIM102 1',
  sectionTitle: 'Cấu trúc dữ liệu',
  status: 'CONFIRMED',
});

function clientListing(...holds: StudentHold[]): FakeSlotGateClient {
  const client = new FakeSlotGateClient();
  client.listsStudentHolds(studentHoldList(...holds));
  return client;
}

describe('RegistrationResultPage', () => {
  it('numbers each registered section with its code and title, in the order of the list', async () => {
    renderRoutes(resultPath, { client: clientListing(registeredHold, secondRegisteredHold) });

    expect(await screen.findByRole('row', { name: '1 SIM101 1 Nhập môn lập trình' })).toBeDefined();
    expect(screen.getByRole('row', { name: '2 SIM102 1 Cấu trúc dữ liệu' })).toBeDefined();
  });

  it('counts the registered sections in the total', async () => {
    renderRoutes(resultPath, { client: clientListing(registeredHold, secondRegisteredHold) });

    expect(await screen.findByRole('row', { name: 'Tổng cộng 2 lớp' })).toBeDefined();
  });

  it('leaves out a seat that is only held', async () => {
    renderRoutes(resultPath, { client: clientListing(aStudentHold(), secondRegisteredHold) });

    expect(await screen.findByRole('row', { name: '1 SIM102 1 Cấu trúc dữ liệu' })).toBeDefined();
    expect(screen.getByRole('row', { name: 'Tổng cộng 1 lớp' })).toBeDefined();
  });

  it('says so when no section is registered', async () => {
    renderRoutes(resultPath, { client: clientListing(aStudentHold()) });

    expect(await screen.findByText('Bạn chưa đăng ký lớp nào.')).toBeDefined();
  });

  it('names the signed-in student', async () => {
    renderRoutes(resultPath, { client: clientListing(registeredHold) });

    expect(await screen.findByText('Sinh viên: Sinh viên Demo 01')).toBeDefined();
  });

  it('shows a loading status until the result arrives', async () => {
    const client = new FakeSlotGateClient();
    client.studentHoldsStayPending();

    renderRoutes(resultPath, { client });

    // The sign-in check answers first, then the holds never do.
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Đang tải kết quả đăng ký…'));
  });

  it('explains a failure to read the result', async () => {
    const client = new FakeSlotGateClient();
    client.failsToListHoldsWith(new SlotGateApiError(503, anErrorBody('GATEWAY_503')));

    renderRoutes(resultPath, { client });

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Không tải được kết quả đăng ký (mã lỗi GATEWAY_503).',
    );
  });

  it('reads the result again on a retry once Slot Gate answers', async () => {
    const client = new FakeSlotGateClient();
    client.failsToListHoldsWith(new SlotGateTransportError('SDK_NETWORK_FAILURE', 'Simulated', {}));
    client.listsStudentHolds(studentHoldList(registeredHold));
    renderRoutes(resultPath, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByRole('row', { name: '1 SIM101 1 Nhập môn lập trình' })).toBeDefined();
  });

  it('opens from the link in the header', async () => {
    // The list page reads the holds for its chosen sections, and the result page reads them again as it opens.
    const client = clientListing(registeredHold);
    client.listsStudentHolds(studentHoldList(registeredHold));
    client.listsSections(sectionList(aSection()));
    renderRoutes('/', { client });

    fireEvent.click(await screen.findByRole('link', { name: 'Kết quả đăng ký' }));

    expect(await screen.findByRole('heading', { name: 'Kết quả đăng ký' })).toBeDefined();
  });
});
