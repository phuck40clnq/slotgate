import { describe, expect, it } from 'vitest';
import { aCatalog, aCatalogSection, aStudentHold } from '../testing/fixtures.ts';
import {
  describeCatalogFailure,
  describeMeeting,
  formatDong,
  formatSchoolDate,
  indexByCode,
  totalsOf,
} from './catalog.ts';
import { SchoolServerError } from './school-server.ts';

describe('totalsOf', () => {
  it('adds up held and registered sections, and nothing for one the catalog does not hold', () => {
    const catalog = indexByCode(
      aCatalog(aCatalogSection(), aCatalogSection({ code: 'SIM201 1', credits: 4, tuition: 2_000_000 })),
    );
    const holds = [
      aStudentHold(),
      aStudentHold({ sectionCode: 'SIM201 1', status: 'CONFIRMED' }),
      aStudentHold({ sectionCode: 'load-m1206-001' }),
    ];

    const totals = totalsOf(holds, catalog);

    expect(totals).toEqual({ credits: 7, tuition: 3_500_000 });
  });
});

describe('describeMeeting', () => {
  it('writes the day, the periods and the room', () => {
    const text = describeMeeting({ day: 3, firstPeriod: 7, lastPeriod: 8, room: 'P402' });

    expect(text).toBe('Thứ 3, tiết 7–8, P402');
  });
});

describe('formatDong', () => {
  it.each([
    [1_500_000, '1.500.000'],
    [500_000, '500.000'],
    [0, '0'],
  ])('writes %i as %s', (amount, expected) => {
    const text = formatDong(amount);

    expect(text).toBe(expected);
  });
});

describe('formatSchoolDate', () => {
  it.each([
    ['the same day as in UTC', '2026-11-27T10:00:00Z', '27/11/2026'],
    ['the next day once it is past midnight at the school', '2026-11-27T18:00:00Z', '28/11/2026'],
  ])('writes %s', (_case, instant, expected) => {
    const text = formatSchoolDate(new Date(instant), 'Asia/Ho_Chi_Minh');

    expect(text).toBe(expected);
  });
});

describe('describeCatalogFailure', () => {
  it.each([
    [
      'names the code of a failure of the school server',
      new SchoolServerError(503, 'CATALOG_UNAVAILABLE'),
      { kind: 'retryable', message: 'Không tải được thông tin lớp của Trường Demo (mã lỗi CATALOG_UNAVAILABLE).' },
    ],
    [
      'asks to sign in again once the session has expired',
      new SchoolServerError(401, 'NOT_SIGNED_IN'),
      { kind: 'ticket-rejected', message: 'Phiên đăng nhập đã hết hạn.' },
    ],
    [
      'offers a retry when the server cannot be reached',
      new TypeError('Failed to fetch'),
      { kind: 'retryable', message: 'Không tải được thông tin lớp của Trường Demo.' },
    ],
  ])('%s', (_case, error, expected) => {
    const failure = describeCatalogFailure(error);

    expect(failure).toEqual(expected);
  });
});
