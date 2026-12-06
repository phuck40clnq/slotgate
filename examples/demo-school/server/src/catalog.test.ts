import { describe, expect, it } from 'vitest';
import { seededCatalog } from './catalog.ts';

describe('seededCatalog', () => {
  it('covers the simulated sections that the seat inventory seeds, by their codes', () => {
    expect(seededCatalog.sections.map((section) => section.code)).toEqual([
      'SIM101 1',
      'SIM101 2',
      'SIM102 1',
      'SIM201 1',
      'SIM202 1',
      'SIM203 1',
      'SIM204 1',
      'SIM301 1',
      'SIM302 1',
      'SIM303 1',
      'SIM401 1',
      'SIM402 1',
    ]);
  });

  it('prices a section by its credits', () => {
    expect(seededCatalog.sections).toContainEqual(
      expect.objectContaining({ code: 'SIM201 1', credits: 4, tuition: 2_000_000 }),
    );
  });

  it('gives the course SIM101 two sections', () => {
    expect(seededCatalog.sections).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'SIM101 1', courseCode: 'SIM101' }),
        expect.objectContaining({ code: 'SIM101 2', courseCode: 'SIM101' }),
      ]),
    );
  });

  it('meets SIM201 1 and SIM202 1 at once, on Tuesday in periods 2 and 3', () => {
    expect(seededCatalog.sections).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'SIM201 1',
          meetings: expect.arrayContaining([{ day: 3, firstPeriod: 1, lastPeriod: 3, room: 'P201' }]),
        }),
        expect.objectContaining({
          code: 'SIM202 1',
          meetings: [{ day: 3, firstPeriod: 2, lastPeriod: 4, room: 'P202' }],
        }),
      ]),
    );
  });
});
