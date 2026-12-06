import { describe, expect, it } from 'vitest';
import { aCatalog, aCatalogSection, aSection, aStudentHold } from '../testing/fixtures.ts';
import { indexByCode } from './catalog.ts';
import { chosenCredits, describeHoldBlock, holdBlocks } from './registration-rules.ts';

// Monday periods 1 to 3, course SIM101, 3 credits.
const sim101First = aSection({ sectionId: '11111111-1111-4111-8111-111111111111', code: 'SIM101 1' });
// Wednesday periods 1 to 3, course SIM101, 3 credits.
const sim101Second = aSection({ sectionId: '22222222-2222-4222-8222-222222222222', code: 'SIM101 2' });
// Tuesday periods 1 to 3, course SIM201, 4 credits.
const sim201 = aSection({ sectionId: '33333333-3333-4333-8333-333333333333', code: 'SIM201 1' });
// Tuesday periods 2 to 4, course SIM202, 3 credits.
const sim202 = aSection({ sectionId: '44444444-4444-4444-8444-444444444444', code: 'SIM202 1' });
// Tuesday periods 4 to 6, course SIM203, 3 credits.
const sim203 = aSection({ sectionId: '55555555-5555-4555-8555-555555555555', code: 'SIM203 1' });

const catalogSections = [
  aCatalogSection({ code: 'SIM101 1' }),
  aCatalogSection({ code: 'SIM101 2', meetings: [{ day: 4, firstPeriod: 1, lastPeriod: 3, room: 'P102' }] }),
  aCatalogSection({
    code: 'SIM201 1',
    courseCode: 'SIM201',
    credits: 4,
    meetings: [{ day: 3, firstPeriod: 1, lastPeriod: 3, room: 'P201' }],
  }),
  aCatalogSection({
    code: 'SIM202 1',
    courseCode: 'SIM202',
    meetings: [{ day: 3, firstPeriod: 2, lastPeriod: 4, room: 'P202' }],
  }),
  aCatalogSection({
    code: 'SIM203 1',
    courseCode: 'SIM203',
    meetings: [{ day: 3, firstPeriod: 4, lastPeriod: 6, room: 'P203' }],
  }),
];

const catalog = indexByCode(aCatalog(...catalogSections));

const sim101FirstChosen = aStudentHold({ sectionId: sim101First.sectionId, sectionCode: 'SIM101 1' });
const sim201Chosen = aStudentHold({ sectionId: sim201.sectionId, sectionCode: 'SIM201 1', status: 'CONFIRMED' });

describe('holdBlocks', () => {
  it('finds a section already chosen', () => {
    const blocks = holdBlocks(sim101First, [sim101FirstChosen], catalog);

    expect(blocks).toEqual([{ kind: 'chosen' }]);
  });

  it('finds a section of a course already chosen', () => {
    const blocks = holdBlocks(sim101Second, [sim101FirstChosen], catalog);

    expect(blocks).toEqual([{ kind: 'same-course', sectionCode: 'SIM101 1' }]);
  });

  it('finds a section that shares a period with a registered one', () => {
    const blocks = holdBlocks(sim202, [sim201Chosen], catalog);

    expect(blocks).toEqual([{ kind: 'clash', sectionCode: 'SIM201 1' }]);
  });

  it('lets a section start in the period after a chosen one ends', () => {
    const blocks = holdBlocks(sim203, [sim201Chosen], catalog);

    expect(blocks).toEqual([]);
  });

  it('finds a section that would take the credits past the most allowed', () => {
    const tightCatalog = indexByCode({ ...aCatalog(...catalogSections), credits: { min: 1, max: 6 } });

    const blocks = holdBlocks(sim203, [sim201Chosen], tightCatalog);

    expect(blocks).toEqual([{ kind: 'over-credits', max: 6 }]);
  });

  it('lets the credits reach the most allowed', () => {
    const tightCatalog = indexByCode({ ...aCatalog(...catalogSections), credits: { min: 1, max: 7 } });

    const blocks = holdBlocks(sim203, [sim201Chosen], tightCatalog);

    expect(blocks).toEqual([]);
  });

  it('finds every rule that a section breaks', () => {
    const tightCatalog = indexByCode({ ...aCatalog(...catalogSections), credits: { min: 1, max: 6 } });
    const sim202Chosen = aStudentHold({ sectionId: sim202.sectionId, sectionCode: 'SIM202 1' });

    const blocks = holdBlocks(sim201, [sim202Chosen, sim101FirstChosen], tightCatalog);

    expect(blocks).toEqual([
      { kind: 'clash', sectionCode: 'SIM202 1' },
      { kind: 'over-credits', max: 6 },
    ]);
  });

  it('checks no rule of the school on a section that its catalog does not hold', () => {
    const loadSection = aSection({ sectionId: '66666666-6666-4666-8666-666666666666', code: 'load-m1206-001' });

    const blocks = holdBlocks(loadSection, [sim201Chosen], catalog);

    expect(blocks).toEqual([]);
  });

  it('checks no rule of the school until its catalog arrives', () => {
    const blocks = holdBlocks(sim101Second, [sim101FirstChosen], undefined);

    expect(blocks).toEqual([]);
  });
});

describe('chosenCredits', () => {
  it('adds the credits of held and registered sections, and nothing for one the catalog does not hold', () => {
    const loadHold = aStudentHold({ sectionId: '66666666-6666-4666-8666-666666666666', sectionCode: 'load-m1206-001' });

    const credits = chosenCredits([sim101FirstChosen, sim201Chosen, loadHold], catalog);

    expect(credits).toBe(7);
  });
});

describe('describeHoldBlock', () => {
  it.each([
    [{ kind: 'chosen' } as const, 'Bạn đã chọn lớp này'],
    [{ kind: 'same-course', sectionCode: 'SIM101 1' } as const, 'Bạn đã chọn lớp SIM101\u00a01 của cùng học phần'],
    [{ kind: 'clash', sectionCode: 'SIM201 1' } as const, 'Trùng lịch với lớp SIM201\u00a01'],
    [{ kind: 'over-credits', max: 25 } as const, 'Vượt quá 25 tín chỉ được đăng ký'],
  ])('writes %o as "%s"', (block, expected) => {
    const text = describeHoldBlock(block);

    expect(text).toBe(expected);
  });
});
