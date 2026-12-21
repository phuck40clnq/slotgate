import type { SeatCountsEvent, SeatHold, SectionList, StudentHoldList } from '../client.ts';
import type { ErrorResponse } from '../errors.ts';

export const sectionId = '6f1c2b9e-3d4a-4c8e-9a51-2e7d0b6c4f13';

export const holdId = 'b2d4e6f8-1a3c-4e5f-8a7b-9c0d1e2f3a4b';

export function aSeatHold(): SeatHold {
  return {
    holdId,
    sectionId,
    studentId: '00000000-0000-0000-0000-00000000000a',
    heldAt: '2026-11-27T10:00:00Z',
    expiresAt: '2026-11-27T10:05:00Z',
    status: 'HELD',
  };
}

export function aConfirmedSeatHold(): SeatHold {
  return { ...aSeatHold(), status: 'CONFIRMED' };
}

export function aStudentHoldList(): StudentHoldList {
  const { heldAt, expiresAt } = aSeatHold();
  return {
    holds: [
      {
        holdId,
        sectionId,
        sectionCode: 'SIM101 1',
        sectionTitle: 'Introduction to Programming',
        heldAt,
        expiresAt,
        status: 'HELD',
      },
    ],
  };
}

export function aSectionList(): SectionList {
  return {
    sections: [
      {
        sectionId,
        code: 'SIM101 1',
        title: 'Introduction to Programming',
        capacity: 60,
        seatsLeft: 42,
      },
    ],
  };
}

export function aSeatCountsEvent(seatsLeft: number): SeatCountsEvent {
  return { sections: [{ sectionId, seatsLeft }] };
}

export function anErrorBody(code: string): ErrorResponse {
  return { code, message: 'Missing or invalid token', traceId: 'trace-1' };
}
