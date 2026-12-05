import type { ErrorResponse, Section, SectionList } from '@slotgate/sdk';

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

export function sectionList(...sections: Section[]): SectionList {
  return { sections };
}

export function anErrorBody(code: string): ErrorResponse {
  return { code, message: 'Simulated failure', traceId: 'trace-1' };
}
