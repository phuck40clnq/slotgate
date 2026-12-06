import { describe, expect, it } from 'vitest';
import { describeCatalogFailure, describeMeeting, formatDong } from './catalog.ts';
import { SchoolServerError } from './school-server.ts';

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
