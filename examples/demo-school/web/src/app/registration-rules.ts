import type { Section, StudentHold } from '@slotgate/sdk';
import type { IndexedCatalog } from './catalog.ts';
import type { CatalogSection, Meeting } from './school-server.ts';

/**
 * A rule of the school that holding a seat in a section would break. The pages check these before they call Slot Gate,
 * which knows nothing of courses, timetables or credits, so a direct call to Slot Gate still passes them.
 */
export type HoldBlock =
  | { readonly kind: 'chosen' }
  | { readonly kind: 'same-course'; readonly sectionCode: string }
  | { readonly kind: 'clash'; readonly sectionCode: string }
  | { readonly kind: 'over-credits'; readonly max: number };

/**
 * Every rule that holding a seat in `section` would break, given the sections the student has chosen, held or
 * registered. Without the school's data on the section, only a section already chosen is found.
 */
export function holdBlocks(
  section: Section,
  chosen: readonly StudentHold[],
  catalog: IndexedCatalog | undefined,
): readonly HoldBlock[] {
  if (chosen.some((hold) => hold.sectionId === section.sectionId)) {
    return [{ kind: 'chosen' }];
  }
  const entry = catalog?.byCode.get(section.code);
  if (catalog === undefined || entry === undefined) {
    return [];
  }
  const others = chosen.flatMap((hold) => catalog.byCode.get(hold.sectionCode) ?? []);
  const sameCourse = others.find((other) => other.courseCode === entry.courseCode);
  const clash = others.find((other) => meetAtOnce(entry, other));
  const credits = chosenCredits(chosen, catalog) + entry.credits;
  const blocks: HoldBlock[] = [];
  if (sameCourse !== undefined) {
    blocks.push({ kind: 'same-course', sectionCode: sameCourse.code });
  }
  if (clash !== undefined) {
    blocks.push({ kind: 'clash', sectionCode: clash.code });
  }
  if (credits > catalog.credits.max) {
    blocks.push({ kind: 'over-credits', max: catalog.credits.max });
  }
  return blocks;
}

/** The credits of the sections the student has held or registered for, of those that the catalog holds. */
export function chosenCredits(chosen: readonly StudentHold[], catalog: IndexedCatalog): number {
  return chosen.reduce((sum, hold) => sum + (catalog.byCode.get(hold.sectionCode)?.credits ?? 0), 0);
}

/** A broken rule in the words of the page. */
export function describeHoldBlock(block: HoldBlock): string {
  switch (block.kind) {
    case 'chosen':
      return 'Bạn đã chọn lớp này';
    case 'same-course':
      return `Bạn đã chọn lớp ${unbroken(block.sectionCode)} của cùng học phần`;
    case 'clash':
      return `Trùng lịch với lớp ${unbroken(block.sectionCode)}`;
    case 'over-credits':
      return `Vượt quá ${block.max} tín chỉ được đăng ký`;
    default: {
      const unhandled: never = block;
      throw new Error(`Unhandled hold block ${String(unhandled)}`);
    }
  }
}

/** A section code such as "SIM101 1", kept on one line by a no-break space. */
function unbroken(sectionCode: string): string {
  return sectionCode.replaceAll(' ', '\u00a0');
}

/** Whether two sections share a period on the same day of the week. */
function meetAtOnce(first: CatalogSection, second: CatalogSection): boolean {
  return first.meetings.some((one) => second.meetings.some((other) => overlap(one, other)));
}

function overlap(one: Meeting, other: Meeting): boolean {
  return one.day === other.day && one.firstPeriod <= other.lastPeriod && other.firstPeriod <= one.lastPeriod;
}
