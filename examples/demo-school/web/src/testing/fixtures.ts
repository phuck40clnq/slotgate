import type {
  ErrorResponse,
  SeatCountsEvent,
  SeatHold,
  Section,
  SectionList,
  StudentHold,
  StudentHoldList,
} from '@slotgate/sdk';
import type { Catalog, CatalogSection } from '../app/school-server.ts';

/** The same hold as `aHold`, as the list of the student's current holds gives it. */
export function aStudentHold(overrides: Partial<StudentHold> = {}): StudentHold {
  const { holdId, sectionId, heldAt, expiresAt } = aHold();
  return {
    holdId,
    sectionId,
    sectionCode: 'SIM101 1',
    sectionTitle: 'Nhập môn lập trình',
    heldAt,
    expiresAt,
    status: 'HELD',
    ...overrides,
  };
}

export function studentHoldList(...holds: StudentHold[]): StudentHoldList {
  return { holds };
}

/** A hold made at 10:00 UTC, the time the fake client answers by default, for five minutes. */
export function aHold(overrides: Partial<SeatHold> = {}): SeatHold {
  return {
    holdId: 'b2d4e6f8-1a3c-4e5f-8a7b-9c0d1e2f3a4b',
    sectionId: '6f1c2b9e-3d4a-4c8e-9a51-2e7d0b6c4f13',
    studentId: '00000000-0000-0000-0000-00000000000a',
    heldAt: '2026-11-27T10:00:00Z',
    expiresAt: '2026-11-27T10:05:00Z',
    status: 'HELD',
    ...overrides,
  };
}

export function aSection(overrides: Partial<Section> = {}): Section {
  return {
    sectionId: '6f1c2b9e-3d4a-4c8e-9a51-2e7d0b6c4f13',
    code: 'SIM101 1',
    title: 'Nhập môn lập trình',
    capacity: 60,
    seatsLeft: 42,
    ...overrides,
  };
}

/** An event of the stream with the seats left in the section of `aSection`, or in another one. */
export function aSeatCountsEvent(seatsLeft: number, sectionId = aSection().sectionId): SeatCountsEvent {
  return { sections: [{ sectionId, seatsLeft }] };
}

export function sectionList(...sections: Section[]): SectionList {
  return { sections };
}

/** The school's own data on the section of `aSection`, joined to it by code. */
export function aCatalogSection(overrides: Partial<CatalogSection> = {}): CatalogSection {
  return {
    code: 'SIM101 1',
    courseCode: 'SIM101',
    credits: 3,
    lecturer: 'Giảng viên Demo 01',
    tuition: 1_500_000,
    meetings: [{ day: 2, firstPeriod: 1, lastPeriod: 3, room: 'P101' }],
    ...overrides,
  };
}

export function aCatalog(...sections: CatalogSection[]): Catalog {
  return { timeZone: 'Asia/Ho_Chi_Minh', credits: { min: 14, max: 25 }, sections };
}

export function anErrorBody(code: string): ErrorResponse {
  return { code, message: 'Simulated failure', traceId: 'trace-1' };
}
