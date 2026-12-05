import type { SectionList } from '../client.ts';
import type { ErrorResponse } from '../errors.ts';

export function aSectionList(): SectionList {
  return {
    sections: [
      {
        sectionId: '6f1c2b9e-3d4a-4c8e-9a51-2e7d0b6c4f13',
        code: 'SIM101 1',
        title: 'Introduction to Programming',
        capacity: 60,
        seatsLeft: 42,
      },
    ],
  };
}

export function anErrorBody(code: string): ErrorResponse {
  return { code, message: 'Missing or invalid token', traceId: 'trace-1' };
}
