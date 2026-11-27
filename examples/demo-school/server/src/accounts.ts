/** A student account of the demo school; the school keeps it, and Slot Gate only ever sees the student ID. */
export interface Account {
  readonly username: string;
  readonly studentId: string;
  readonly displayName: string;
  /** Written by `hashPassword`; the demo passwords are listed in the README, never here. */
  readonly passwordHash: string;
}

/** Fictional students, so that the demo has no real personal data. */
export const seededAccounts: readonly Account[] = [
  {
    username: 'sv01',
    studentId: 'dea3699b-4059-47fd-90f9-b43d18cdb65f',
    displayName: 'Sinh viên Demo 01',
    passwordHash: 'scrypt:16384:8:1:YPsT4JCI3f1wZ9aEq5BoBg:4V_xr4Uamb8fwhSy0rUamD-Xe_6GznF7D9VAktxwvT0',
  },
  {
    username: 'sv02',
    studentId: '08583d6b-695c-40b9-b9e9-8280a79ac1e7',
    displayName: 'Sinh viên Demo 02',
    passwordHash: 'scrypt:16384:8:1:NJKCy88mOgucOGH07MVj9A:teF_PRk3NCK5-CUoC2XjROk6J9v4ncyMLd1hgQpIy3g',
  },
  {
    username: 'sv03',
    studentId: '88291a34-0bb1-480d-9642-c5de8c671e86',
    displayName: 'Sinh viên Demo 03',
    passwordHash: 'scrypt:16384:8:1:jF6KArYH6BqePKU-uOT1ug:dGvKxJdtNpEybxviK_GriaPSgYFmIqgcWOrhWNJJtCM',
  },
];
