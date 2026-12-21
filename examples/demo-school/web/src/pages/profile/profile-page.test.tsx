import { SlotGateApiError, type StudentHold } from '@slotgate/sdk';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SchoolServerError } from '../../app/school-server.ts';
import { FakeSchoolServer } from '../../testing/fake-school-server.ts';
import { FakeSlotGateClient } from '../../testing/fake-slot-gate-client.ts';
import { aCatalog, aCatalogSection, anErrorBody, aStudentHold, studentHoldList } from '../../testing/fixtures.ts';
import { renderRoutes } from '../../testing/render-page.tsx';

const registeredHold = aStudentHold({ status: 'CONFIRMED' });

const secondRegisteredHold = aStudentHold({
  holdId: '0d9c8b7a-6f5e-4d3c-8b2a-1f0e9d8c7b6a',
  sectionCode: 'SIM201 1',
  status: 'CONFIRMED',
});

function clientListing(...holds: StudentHold[]): FakeSlotGateClient {
  const client = new FakeSlotGateClient();
  client.listsStudentHolds(studentHoldList(...holds));
  return client;
}

/** What the page says on the student, as "name: value". */
function facts(): string[] {
  const values = screen.getAllByRole('definition');
  return screen.getAllByRole('term').map((term, index) => `${term.textContent}: ${values[index]?.textContent}`);
}

describe('ProfilePage', () => {
  it("names the student and adds up their registered sections, beside the round's range of credits", async () => {
    const schoolServer = new FakeSchoolServer();
    schoolServer.catalog = aCatalog(
      aCatalogSection(),
      aCatalogSection({ code: 'SIM201 1', credits: 4, tuition: 2_000_000 }),
    );

    renderRoutes('/profile', { client: clientListing(registeredHold, secondRegisteredHold), schoolServer });

    await screen.findByText('3.500.000 đồng');
    expect(facts()).toEqual([
      'Họ tên: Sinh viên Demo 01',
      'Lớp đã đăng ký: 2 lớp',
      'Tổng tín chỉ: 7 (đợt này từ 14 đến 25)',
      'Tổng học phí: 3.500.000 đồng',
    ]);
  });

  it('leaves out a seat that is only held', async () => {
    renderRoutes('/profile', { client: clientListing(aStudentHold()) });

    await screen.findByText('0 đồng');
    expect(facts()).toEqual([
      'Họ tên: Sinh viên Demo 01',
      'Lớp đã đăng ký: 0 lớp',
      'Tổng tín chỉ: 0 (đợt này từ 14 đến 25)',
      'Tổng học phí: 0 đồng',
    ]);
  });

  it('keeps the number of sections when the catalog of the school fails to load, and explains why', async () => {
    const schoolServer = new FakeSchoolServer();
    schoolServer.catalogFailure = new SchoolServerError(503, 'CATALOG_UNAVAILABLE');

    renderRoutes('/profile', { client: clientListing(registeredHold), schoolServer });

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Không tải được thông tin lớp của Trường Demo (mã lỗi CATALOG_UNAVAILABLE).',
    );
    await screen.findByText('1 lớp');
    expect(facts()).toEqual([
      'Họ tên: Sinh viên Demo 01',
      'Lớp đã đăng ký: 1 lớp',
      'Tổng tín chỉ: —',
      'Tổng học phí: —',
    ]);
  });

  it('fills the totals after a retry once the school answers again', async () => {
    const schoolServer = new FakeSchoolServer();
    schoolServer.catalogFailure = new SchoolServerError(503, 'CATALOG_UNAVAILABLE');
    renderRoutes('/profile', { client: clientListing(registeredHold), schoolServer });
    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    schoolServer.catalogFailure = undefined;

    fireEvent.click(retry);

    expect(await screen.findByText('1.500.000 đồng')).toBeDefined();
  });

  it('shows a loading status, and dashes instead of zeros, until the registered sections arrive', async () => {
    const client = new FakeSlotGateClient();
    client.studentHoldsStayPending();

    renderRoutes('/profile', { client });

    // The sign-in check answers first, then the holds never do.
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Đang tải các lớp đã đăng ký…'));
    expect(facts()).toEqual(['Họ tên: Sinh viên Demo 01', 'Lớp đã đăng ký: —', 'Tổng tín chỉ: —', 'Tổng học phí: —']);
  });

  it('explains a failure to read the registered sections, and reads them again on a retry', async () => {
    const client = new FakeSlotGateClient();
    client.failsToListHoldsWith(new SlotGateApiError(503, anErrorBody('GATEWAY_503')));
    client.listsStudentHolds(studentHoldList(registeredHold));
    renderRoutes('/profile', { client });

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Không tải được các lớp đã đăng ký (mã lỗi GATEWAY_503).',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByText('1 lớp')).toBeDefined();
  });
});
