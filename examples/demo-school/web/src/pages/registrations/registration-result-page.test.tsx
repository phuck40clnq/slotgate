import { SlotGateApiError, SlotGateTransportError, type StudentHold } from '@slotgate/sdk';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SchoolServerError } from '../../app/school-server.ts';
import { FakeSchoolServer } from '../../testing/fake-school-server.ts';
import { FakeSlotGateClient } from '../../testing/fake-slot-gate-client.ts';
import {
  aCatalog,
  aCatalogSection,
  anErrorBody,
  aSection,
  aStudentHold,
  sectionList,
  studentHoldList,
} from '../../testing/fixtures.ts';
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

/** A school server whose catalog holds both registered sections. */
function schoolServerHoldingBoth(): FakeSchoolServer {
  const schoolServer = new FakeSchoolServer();
  schoolServer.catalog = aCatalog(
    aCatalogSection(),
    aCatalogSection({
      code: 'SIM102 1',
      courseCode: 'SIM102',
      lecturer: 'Giảng viên Demo 03',
      meetings: [{ day: 2, firstPeriod: 4, lastPeriod: 6, room: 'P103' }],
    }),
  );
  return schoolServer;
}

function clientListing(...holds: StudentHold[]): FakeSlotGateClient {
  const client = new FakeSlotGateClient();
  client.listsStudentHolds(studentHoldList(...holds));
  return client;
}

describe('RegistrationResultPage', () => {
  it("numbers each registered section with the school's data on it, in the order of the list", async () => {
    const client = clientListing(registeredHold, secondRegisteredHold);

    renderRoutes(resultPath, { client, schoolServer: schoolServerHoldingBoth() });

    expect(
      await screen.findByRole('row', { name: '1 SIM101 Nhập môn lập trình 3 1.500.000 SIM101 1 2 1–3 P101' }),
    ).toBeDefined();
    expect(
      screen.getByRole('row', { name: '2 SIM102 Cấu trúc dữ liệu 3 1.500.000 SIM102 1 2 4–6 P103' }),
    ).toBeDefined();
  });

  it('totals the credits, the tuition and the registered sections', async () => {
    const client = clientListing(registeredHold, secondRegisteredHold);

    renderRoutes(resultPath, { client, schoolServer: schoolServerHoldingBoth() });

    expect(await screen.findByRole('row', { name: 'Tổng cộng 6 3.000.000 2 lớp' })).toBeDefined();
  });

  it('leaves out a seat that is only held', async () => {
    const client = clientListing(aStudentHold(), secondRegisteredHold);

    renderRoutes(resultPath, { client, schoolServer: schoolServerHoldingBoth() });

    expect(
      await screen.findByRole('row', { name: '1 SIM102 Cấu trúc dữ liệu 3 1.500.000 SIM102 1 2 4–6 P103' }),
    ).toBeDefined();
    expect(screen.getByRole('row', { name: 'Tổng cộng 3 1.500.000 1 lớp' })).toBeDefined();
  });

  it('writes each weekly meeting of a section on a line of its own', async () => {
    const schoolServer = new FakeSchoolServer();
    schoolServer.catalog = aCatalog(
      aCatalogSection({
        meetings: [
          { day: 3, firstPeriod: 1, lastPeriod: 3, room: 'P201' },
          { day: 5, firstPeriod: 1, lastPeriod: 2, room: 'P202' },
        ],
      }),
    );

    renderRoutes(resultPath, { client: clientListing(registeredHold), schoolServer });

    const cells = within(await screen.findByRole('row', { name: /^1 SIM101 / })).getAllByRole('cell');
    expect(cells.map((cell) => cell.textContent)).toEqual([
      '1',
      'SIM101',
      'Nhập môn lập trình',
      '3',
      '1.500.000',
      'SIM101 1',
      '3\n5',
      '1–3\n1–2',
      'P201\nP202',
    ]);
  });

  it('shows dashes for a section that the catalog does not hold, and leaves it out of the totals', async () => {
    const client = clientListing(registeredHold, secondRegisteredHold);

    renderRoutes(resultPath, { client });

    expect(await screen.findByRole('row', { name: '2 — Cấu trúc dữ liệu — — SIM102 1 — — —' })).toBeDefined();
    expect(await screen.findByRole('row', { name: 'Tổng cộng 3 1.500.000 2 lớp' })).toBeDefined();
  });

  it('dates the result by the clock of Slot Gate, in the time zone of the school', async () => {
    const client = clientListing(registeredHold);
    client.setServerTime('2026-11-27T18:00:00Z');

    renderRoutes(resultPath, { client });

    expect(await screen.findByText('Ngày xem: 28/11/2026')).toBeDefined();
  });

  it('keeps the result of Slot Gate when the catalog of the school fails to load, and explains why', async () => {
    const schoolServer = new FakeSchoolServer();
    schoolServer.catalogFailure = new SchoolServerError(503, 'CATALOG_UNAVAILABLE');

    renderRoutes(resultPath, { client: clientListing(registeredHold), schoolServer });

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Không tải được thông tin lớp của Trường Demo (mã lỗi CATALOG_UNAVAILABLE).',
    );
    expect(await screen.findByRole('row', { name: 'Tổng cộng — — 1 lớp' })).toBeDefined();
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

    expect(
      await screen.findByRole('row', { name: '1 SIM101 Nhập môn lập trình 3 1.500.000 SIM101 1 2 1–3 P101' }),
    ).toBeDefined();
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
