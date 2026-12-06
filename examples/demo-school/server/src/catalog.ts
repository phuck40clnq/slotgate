/** A day of the week: 2 for Monday to 7 for Saturday, as Vietnamese timetables write "Thứ 2" to "Thứ 7". */
export type Weekday = 2 | 3 | 4 | 5 | 6 | 7;

/** When and where a section meets each week, as the school's timetable writes it. */
export interface Meeting {
  readonly day: Weekday;
  readonly firstPeriod: number;
  readonly lastPeriod: number;
  readonly room: string;
}

/** What the school keeps on one of its sections beside the seats that Slot Gate counts, joined to it by `code`. */
export interface CatalogSection {
  readonly code: string;
  /** Shared by every section of one course, of which a student registers for one only. */
  readonly courseCode: string;
  readonly credits: number;
  readonly lecturer: string;
  /** In Vietnamese đồng. */
  readonly tuition: number;
  readonly meetings: readonly Meeting[];
}

/** The school's own data for its registration round; Slot Gate never sees it. */
export interface Catalog {
  /** The time zone that the school shows its dates in. */
  readonly timeZone: string;
  /** How many credits a student may register for in the round. */
  readonly credits: { readonly min: number; readonly max: number };
  readonly sections: readonly CatalogSection[];
}

// A generated price per credit, so that tuition follows credits as it does at most schools.
const tuitionPerCredit = 500_000;

/**
 * Generated data for the simulated sections that the seat inventory seeds, so that the demo has no real school data.
 * `SIM101 1` and `SIM101 2` share a course, `SIM201 1` and `SIM202 1` meet at once, and all courses together exceed the
 * credits a student may take, so that every rule the pages check can be shown.
 */
export const seededCatalog: Catalog = {
  timeZone: 'Asia/Ho_Chi_Minh',
  credits: { min: 14, max: 25 },
  sections: [
    section('SIM101 1', 'SIM101', 3, 'Giảng viên Demo 01', [meeting(2, 1, 3, 'P101')]),
    section('SIM101 2', 'SIM101', 3, 'Giảng viên Demo 02', [meeting(4, 1, 3, 'P102')]),
    section('SIM102 1', 'SIM102', 3, 'Giảng viên Demo 03', [meeting(2, 4, 6, 'P103')]),
    section('SIM201 1', 'SIM201', 4, 'Giảng viên Demo 04', [meeting(3, 1, 3, 'P201'), meeting(5, 1, 2, 'P201')]),
    section('SIM202 1', 'SIM202', 3, 'Giảng viên Demo 05', [meeting(3, 2, 4, 'P202')]),
    section('SIM203 1', 'SIM203', 3, 'Giảng viên Demo 06', [meeting(4, 4, 6, 'P203')]),
    section('SIM204 1', 'SIM204', 3, 'Giảng viên Demo 07', [meeting(5, 4, 6, 'P204')]),
    section('SIM301 1', 'SIM301', 3, 'Giảng viên Demo 08', [meeting(6, 1, 3, 'P301')]),
    section('SIM302 1', 'SIM302', 3, 'Giảng viên Demo 09', [meeting(6, 4, 6, 'P302')]),
    section('SIM303 1', 'SIM303', 3, 'Giảng viên Demo 10', [meeting(7, 1, 3, 'P303')]),
    section('SIM401 1', 'SIM401', 4, 'Giảng viên Demo 11', [meeting(7, 4, 6, 'P401')]),
    section('SIM402 1', 'SIM402', 2, 'Giảng viên Demo 12', [meeting(3, 7, 8, 'P402')]),
  ],
};

function section(
  code: string,
  courseCode: string,
  credits: number,
  lecturer: string,
  meetings: readonly Meeting[],
): CatalogSection {
  return { code, courseCode, credits, lecturer, tuition: credits * tuitionPerCredit, meetings };
}

function meeting(day: Weekday, firstPeriod: number, lastPeriod: number, room: string): Meeting {
  return { day, firstPeriod, lastPeriod, room };
}
