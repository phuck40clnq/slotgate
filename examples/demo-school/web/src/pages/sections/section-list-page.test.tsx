import { type SeatHold, type SectionList, SlotGateApiError, SlotGateTransportError } from '@slotgate/sdk';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SchoolServerError } from '../../app/school-server.ts';
import { RequireSignIn } from '../../app/sign-in.tsx';
import { FakeSchoolServer } from '../../testing/fake-school-server.ts';
import { FakeSlotGateClient } from '../../testing/fake-slot-gate-client.ts';
import {
  aCatalog,
  aCatalogSection,
  aHold,
  anErrorBody,
  aSection,
  aStudentHold,
  sectionList,
  studentHoldList,
} from '../../testing/fixtures.ts';
import { renderPage, renderRoutes } from '../../testing/render-page.tsx';
import { SectionListPage } from './section-list-page.tsx';

/** A client whose student has chosen no section yet, as the table of chosen sections first reads. */
function aClientWithoutHolds(): FakeSlotGateClient {
  const client = new FakeSlotGateClient();
  client.listsStudentHolds(studentHoldList());
  return client;
}

/** An answer that a test settles itself, to decide which of two answers arrives first. */
function settledLater<T>() {
  let settle: (value: T) => void = () => {};
  const promise = new Promise<T>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

/** What the list of open sections shows as the seats left in the section with this code. */
function seatsLeftIn(code: string): string | null | undefined {
  const list = within(screen.getByRole('table', { name: /^Các lớp đang mở/ }));
  const column = list.getAllByRole('columnheader').findIndex((header) => header.textContent === 'Còn trống');
  const row = list.getByRole('row', { name: new RegExp(`^${code} `) });
  return within(row).getAllByRole('cell')[column]?.textContent;
}

describe('SectionListPage', () => {
  it("lists each section with its code, title, the school's data on it, seats left and capacity", async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection({ code: 'SIM101 1', title: 'Nhập môn lập trình' })));

    renderPage(<SectionListPage />, { client });

    expect(
      await screen.findByRole('row', {
        name: 'SIM101 1 Nhập môn lập trình 3 Thứ 2, tiết 1–3, P101 Giảng viên Demo 01 1.500.000 42 60 Giữ chỗ',
      }),
    ).toBeDefined();
  });

  it('writes each weekly meeting of a section on a line of its own', async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection({ code: 'SIM201 1', title: 'Cơ sở dữ liệu' })));
    const schoolServer = new FakeSchoolServer();
    schoolServer.catalog = aCatalog(
      aCatalogSection({
        code: 'SIM201 1',
        meetings: [
          { day: 3, firstPeriod: 1, lastPeriod: 3, room: 'P201' },
          { day: 5, firstPeriod: 1, lastPeriod: 2, room: 'P201' },
        ],
      }),
    );

    renderPage(<SectionListPage />, { client, schoolServer });

    const cell = await screen.findByRole('cell', { name: /^Thứ 3/ });
    expect(cell.textContent).toBe('Thứ 3, tiết 1–3, P201\nThứ 5, tiết 1–2, P201');
  });

  it('shows dashes for the school data of a section that the catalog of the school does not hold', async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection({ code: 'load-m1206-001', title: 'Lớp thử tải' })));

    renderPage(<SectionListPage />, { client });

    await screen.findByText(/^Đợt này bạn đăng ký được/);
    expect(await screen.findByRole('row', { name: 'load-m1206-001 Lớp thử tải — — — — 42 60 Giữ chỗ' })).toBeDefined();
  });

  it('tells how many credits the student may register for in the round', async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection()));

    renderPage(<SectionListPage />, { client });

    expect(await screen.findByText('Đợt này bạn đăng ký được từ 14 đến 25 tín chỉ.')).toBeDefined();
  });

  it('keeps the list of Slot Gate when the catalog of the school fails to load, and explains why', async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection({ code: 'SIM101 1', title: 'Nhập môn lập trình' })));
    const schoolServer = new FakeSchoolServer();
    schoolServer.catalogFailure = new SchoolServerError(503, 'CATALOG_UNAVAILABLE');

    renderPage(<SectionListPage />, { client, schoolServer });

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Không tải được thông tin lớp của Trường Demo (mã lỗi CATALOG_UNAVAILABLE).',
    );
    expect(await screen.findByRole('row', { name: 'SIM101 1 Nhập môn lập trình — — — — 42 60 Giữ chỗ' })).toBeDefined();
  });

  it('fills the school data after a retry once the school answers again', async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection()));
    const schoolServer = new FakeSchoolServer();
    schoolServer.catalogFailure = new SchoolServerError(503, 'CATALOG_UNAVAILABLE');
    renderPage(<SectionListPage />, { client, schoolServer });
    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    schoolServer.catalogFailure = undefined;

    fireEvent.click(retry);

    expect(await screen.findByText('Đợt này bạn đăng ký được từ 14 đến 25 tín chỉ.')).toBeDefined();
  });

  it('marks a section without seats left as full', async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection({ code: 'SIM102 1', title: 'Cấu trúc dữ liệu', seatsLeft: 0 })));

    renderPage(<SectionListPage />, { client });

    expect(
      await screen.findByRole('row', { name: 'SIM102 1 Cấu trúc dữ liệu — — — — Hết chỗ 60 Giữ chỗ' }),
    ).toBeDefined();
  });

  it.each([
    [6, '6', 'seats'],
    [5, '5', 'seats seats-few'],
    [1, '1', 'seats seats-few'],
    [0, 'Hết chỗ', 'seats seats-none'],
  ])('writes %i seats left as "%s", in the colour of that many', async (seatsLeft, text, className) => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection({ seatsLeft })));

    renderPage(<SectionListPage />, { client });

    expect((await screen.findByText(text)).className).toBe(className);
  });

  it('says so when no section is open', async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList());

    renderPage(<SectionListPage />, { client });

    expect(await screen.findByText('Chưa có lớp nào mở.')).toBeDefined();
  });

  it('explains that holding a seat keeps it at once for a few minutes, until the student confirms', async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection()));

    renderPage(<SectionListPage />, { client });

    expect(await screen.findByText(/^Bấm “Giữ chỗ” là Slot Gate giữ chỗ cho bạn ngay, trong vài phút\./)).toBeDefined();
  });

  it('shows a loading status until the list arrives', () => {
    const client = aClientWithoutHolds();
    client.staysPending();

    renderPage(<SectionListPage />, { client });

    expect(screen.getAllByRole('status').map((status) => status.textContent)).toEqual([
      'Đang tải danh sách lớp…',
      'Đang tải các lớp đã chọn…',
    ]);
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
    [
      'no ticket from the school',
      new SchoolServerError(503, 'TICKET_UNAVAILABLE'),
      'Trường Demo chưa cấp được vé Slot Gate cho bạn (mã lỗi TICKET_UNAVAILABLE).',
    ],
    [
      'a session that expired at the school',
      new SchoolServerError(401, 'NOT_SIGNED_IN'),
      'Phiên đăng nhập đã hết hạn.',
    ],
    ['an error outside the SDK', new Error('Simulated'), 'Không tải được danh sách lớp.'],
  ])('explains %s', async (_case, error, message) => {
    const client = aClientWithoutHolds();
    client.failsWith(error);

    renderPage(<SectionListPage />, { client });

    expect((await screen.findByRole('alert')).textContent).toContain(message);
  });

  it('signs the student out to sign in again when the gateway rejects the ticket', async () => {
    const client = aClientWithoutHolds();
    client.failsWith(new SlotGateApiError(401, anErrorBody('GATEWAY_401')));
    renderPage(
      <RequireSignIn>
        <SectionListPage />
      </RequireSignIn>,
      { client },
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Đăng nhập lại' }));

    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeDefined();
  });

  it('lists the sections after a retry once Slot Gate answers again', async () => {
    const client = aClientWithoutHolds();
    client.failsWith(new SlotGateTransportError('SDK_NETWORK_FAILURE', 'Simulated', {}));
    client.listsSections(sectionList(aSection()));
    renderPage(<SectionListPage />, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByRole('table')).toBeDefined();
  });
});

describe('SectionListPage, holding a seat', () => {
  const secondSection = aSection({ sectionId: '7a2d3c0f-4e5b-4d9f-8b62-3f8e1c7d5a24', code: 'SIM102 1' });

  it('holds a seat in the chosen section and lists it among the chosen sections', async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection(), secondSection));
    client.holdsSeat(aHold());
    client.listsStudentHolds(studentHoldList(aStudentHold()));
    renderRoutes('/', { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Giữ chỗ lớp SIM101 1' }));

    expect(await screen.findByRole('row', { name: 'SIM101 1 Nhập môn lập trình Đang giữ 5:00' })).toBeDefined();
    expect(client.reservedSections).toEqual([aSection().sectionId]);
  });

  it.each([
    [42, '41'],
    [1, 'Hết chỗ'],
  ])('counts the new seat in a list of %i seats left as "%s", without reading the list again', async (left, shown) => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection({ seatsLeft: left }), secondSection));
    client.holdsSeat(aHold());
    client.listsStudentHolds(studentHoldList(aStudentHold()));
    renderPage(<SectionListPage />, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Giữ chỗ lớp SIM101 1' }));

    await screen.findByRole('row', { name: /Đang giữ 5:00$/ });
    expect(seatsLeftIn('SIM101 1')).toBe(shown);
    expect(seatsLeftIn('SIM102 1')).toBe('42');
  });

  it('keeps the seats left when Slot Gate returns a hold that the student already had', async () => {
    const client = aClientWithoutHolds();
    client.setServerTime('2026-11-27T10:01:00.000Z');
    client.listsSections(sectionList(aSection()));
    client.holdsSeat(aHold({ heldAt: '2026-11-27T10:00:58Z' }));
    client.listsStudentHolds(studentHoldList(aStudentHold()));
    renderPage(<SectionListPage />, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Giữ chỗ lớp SIM101 1' }));

    await screen.findByRole('row', { name: /Đang giữ 4:00$/ });
    expect(seatsLeftIn('SIM101 1')).toBe('42');
  });

  it('counts a new seat that seems a second older than the click, as the clock of the SDK runs ahead', async () => {
    const client = aClientWithoutHolds();
    client.setServerTime('2026-11-27T10:01:00.000Z');
    client.listsSections(sectionList(aSection()));
    client.holdsSeat(aHold({ heldAt: '2026-11-27T10:00:59Z' }));
    client.listsStudentHolds(studentHoldList(aStudentHold()));
    renderPage(<SectionListPage />, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Giữ chỗ lớp SIM101 1' }));

    await screen.findByRole('row', { name: /Đang giữ 4:00$/ });
    expect(seatsLeftIn('SIM101 1')).toBe('41');
  });

  it('keeps a newer list that arrives before the hold, as it may already count the seat', async () => {
    const newerList = settledLater<SectionList>();
    const newHold = settledLater<SeatHold>();
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection()));
    client.listsStudentHolds(studentHoldList());
    client.listsSections(newerList.promise);
    client.holdsSeat(newHold.promise);
    client.listsStudentHolds(studentHoldList(aStudentHold()));
    renderPage(<SectionListPage />, { client });
    const button = await screen.findByRole('button', { name: 'Giữ chỗ lớp SIM101 1' });

    fireEvent(window, new Event('visibilitychange'));
    fireEvent.click(button);
    await waitFor(() => expect(client.reservedSections).toHaveLength(1));
    await act(async () => newerList.settle(sectionList(aSection({ seatsLeft: 30 }))));
    newHold.settle(aHold());

    await screen.findByRole('row', { name: /Đang giữ 5:00$/ });
    expect(seatsLeftIn('SIM101 1')).toBe('30');
  });

  it.each([
    ['HOLD_EXPIRED', 409],
    ['HOLD_NOT_FOUND', 404],
  ])('offers the last seat again once confirming it fails with %s', async (code, status) => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection({ seatsLeft: 1 })));
    client.holdsSeat(aHold());
    client.listsStudentHolds(studentHoldList(aStudentHold()));
    client.failsToConfirmWith(new SlotGateApiError(status, anErrorBody(code)));
    client.listsStudentHolds(studentHoldList());
    client.listsSections(sectionList(aSection({ seatsLeft: 1 })));
    renderPage(<SectionListPage />, { client });
    fireEvent.click(await screen.findByRole('button', { name: 'Giữ chỗ lớp SIM101 1' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận đăng ký' }));

    await waitFor(() => expect(seatsLeftIn('SIM101 1')).toBe('1'));
    expect(screen.getByRole('button', { name: 'Giữ chỗ lớp SIM101 1' }).hasAttribute('disabled')).toBe(false);
  });

  it('does not read the list again once the seat is confirmed', async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection()));
    client.holdsSeat(aHold());
    client.listsStudentHolds(studentHoldList(aStudentHold()));
    client.confirmsHold(aHold({ status: 'CONFIRMED' }));
    client.listsStudentHolds(studentHoldList(aStudentHold({ status: 'CONFIRMED' })));
    client.listsSections(sectionList(aSection({ seatsLeft: 30 })));
    renderPage(<SectionListPage />, { client });
    fireEvent.click(await screen.findByRole('button', { name: 'Giữ chỗ lớp SIM101 1' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận đăng ký' }));

    await screen.findByRole('row', { name: /Đã đăng ký$/ });
    expect(seatsLeftIn('SIM101 1')).toBe('41');
  });

  it('retries a hold that failed on the way, since holding again cannot hold a second seat', async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection()));
    client.failsToHoldWith(new SlotGateTransportError('SDK_NETWORK_FAILURE', 'Simulated', {}));
    client.holdsSeat(aHold());
    client.listsStudentHolds(studentHoldList(aStudentHold()));
    renderRoutes('/', { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Giữ chỗ lớp SIM101 1' }));

    expect(await screen.findByRole('row', { name: 'SIM101 1 Nhập môn lập trình Đang giữ 5:00' })).toBeDefined();
    expect(client.reservedSections).toEqual([aSection().sectionId, aSection().sectionId]);
  });

  it('offers no hold in a section without seats left', async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection({ seatsLeft: 0 })));

    renderPage(<SectionListPage />, { client });

    expect((await screen.findByRole('button', { name: 'Giữ chỗ lớp SIM101 1' })).hasAttribute('disabled')).toBe(true);
  });

  it('lets no second hold start while one is on its way', async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection(), secondSection));
    client.holdStaysPending();
    renderPage(<SectionListPage />, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Giữ chỗ lớp SIM101 1' }));

    const buttons = [
      await screen.findByRole('button', { name: 'Đang giữ chỗ lớp SIM101 1' }),
      screen.getByRole('button', { name: 'Giữ chỗ lớp SIM102 1' }),
    ];
    expect(buttons.map((button) => button.hasAttribute('disabled'))).toEqual([true, true]);
  });

  it('says the section has just filled up and lists the sections again', async () => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection({ seatsLeft: 1 })));
    client.failsToHoldWith(new SlotGateApiError(409, anErrorBody('SECTION_FULL')));
    client.listsSections(sectionList(aSection({ seatsLeft: 0 })));
    renderPage(<SectionListPage />, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Giữ chỗ lớp SIM101 1' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Lớp SIM101 1 vừa hết chỗ.');
    expect(await screen.findByRole('cell', { name: 'Hết chỗ' })).toBeDefined();
  });

  it.each([
    ['a closed section', new SlotGateApiError(404, anErrorBody('SECTION_NOT_FOUND')), 'Lớp SIM101 1 không còn mở.'],
    ['a rejected ticket', new SlotGateApiError(401, anErrorBody('GATEWAY_401')), 'Vé không hợp lệ hoặc đã hết hạn.'],
    [
      'an unreadable response',
      new SlotGateTransportError('SDK_UNREADABLE_RESPONSE', 'Simulated', { status: 502 }),
      'Không giữ được chỗ ở lớp SIM101 1 (mã lỗi SDK_UNREADABLE_RESPONSE).',
    ],
  ])('explains a hold refused for %s', async (_case, error, message) => {
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection()));
    client.failsToHoldWith(error);
    client.listsSections(sectionList(aSection()));
    renderPage(<SectionListPage />, { client });

    fireEvent.click(await screen.findByRole('button', { name: 'Giữ chỗ lớp SIM101 1' }));

    expect((await screen.findByRole('alert')).textContent).toContain(message);
  });

  it('holds the seat when the student tries again after the retries ran out', async () => {
    const networkFailure = new SlotGateTransportError('SDK_NETWORK_FAILURE', 'Simulated', {});
    const client = aClientWithoutHolds();
    client.listsSections(sectionList(aSection()));
    client.failsToHoldWith(networkFailure);
    client.failsToHoldWith(networkFailure);
    client.failsToHoldWith(networkFailure);
    client.holdsSeat(aHold());
    client.listsStudentHolds(studentHoldList(aStudentHold()));
    renderRoutes('/', { client });
    fireEvent.click(await screen.findByRole('button', { name: 'Giữ chỗ lớp SIM101 1' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByRole('row', { name: 'SIM101 1 Nhập môn lập trình Đang giữ 5:00' })).toBeDefined();
  });
});

describe('SectionListPage, rules of the school', () => {
  it('offers no second hold in a section already chosen, and says why', async () => {
    const client = new FakeSlotGateClient();
    client.listsStudentHolds(studentHoldList(aStudentHold()));
    client.listsSections(sectionList(aSection()));

    renderPage(<SectionListPage />, { client });

    const button = await screen.findByRole('button', {
      name: 'Giữ chỗ lớp SIM101 1',
      description: 'Bạn đã chọn lớp này',
    });
    expect(button.hasAttribute('disabled')).toBe(true);
  });

  it('offers no hold in a section that meets at once with a registered one, and says why', async () => {
    const client = new FakeSlotGateClient();
    client.listsStudentHolds(studentHoldList(aStudentHold({ status: 'CONFIRMED' })));
    client.listsSections(
      sectionList(aSection({ sectionId: '7a2d3c0f-4e5b-4d9f-8b62-3f8e1c7d5a24', code: 'SIM102 1' })),
    );
    const schoolServer = new FakeSchoolServer();
    schoolServer.catalog = aCatalog(
      aCatalogSection(),
      aCatalogSection({
        code: 'SIM102 1',
        courseCode: 'SIM102',
        meetings: [{ day: 2, firstPeriod: 2, lastPeriod: 4, room: 'P103' }],
      }),
    );

    renderPage(<SectionListPage />, { client, schoolServer });

    const button = await screen.findByRole('button', {
      name: 'Giữ chỗ lớp SIM102 1',
      description: 'Trùng lịch với lớp SIM101\u00a01',
    });
    expect(button.hasAttribute('disabled')).toBe(true);
  });
});
