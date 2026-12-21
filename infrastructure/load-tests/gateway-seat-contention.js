// Checks through the gateway that a section is never oversold when every student asks for its few seats at once
// (CORE-01): exactly as many holds succeed as it has seats, and every other student is told that it is full.
// Each student first holds a seat in a section with room for all, so that the contention starts on open connections.
import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { SharedArray } from 'k6/data';
import { Counter } from 'k6/metrics';

const RUN_ID = __ENV.RUN_ID;
const SEATS = Number(__ENV.SEATS || 10);
const WARMUP_SECONDS = Number(__ENV.WARMUP_SECONDS || 15);
const SEAT_INVENTORY_URL = __ENV.SEAT_INVENTORY_URL || 'http://localhost:8084';
// The secret that seat-inventory-service asks of a caller that skips the gateway (ADR-0021).
const GATEWAY_SECRET = __ENV.GATEWAY_SECRET || 'local-gateway-secret-which-protects-nothing';
const GATEWAY_URL = __ENV.GATEWAY_URL || 'http://localhost:8080';

// Each entry is {"student": "<uuid>", "token": "<token whose sub is that student>"}.
const STUDENTS = new SharedArray('students', () => JSON.parse(open(__ENV.STUDENTS_FILE)));

if (!RUN_ID) {
  throw new Error('RUN_ID must name the run, so that its section codes are new');
}
if (!(SEATS >= 1 && SEATS < STUDENTS.length)) {
  throw new Error(`SEATS must be at least 1 and below the ${STUDENTS.length} students, so that they contend`);
}

const seatsHeld = new Counter('seats_held');
const refusedAsFull = new Counter('refused_as_full');

// A refusal is an expected answer here, so k6 must not report it as a failed request.
http.setResponseCallback(http.expectedStatuses(200, 201, 409));

export const options = {
  scenarios: {
    contention: {
      executor: 'per-vu-iterations',
      vus: STUDENTS.length,
      iterations: 1,
      maxDuration: '5m',
    },
  },
  summaryTrendStats: ['min', 'med', 'p(90)', 'p(99)', 'max', 'count'],
  thresholds: {
    // This threshold makes the summary report the contended holds apart from the warm-up and the setup.
    'http_req_duration{phase:measure}': ['max>=0'],
    checks: ['rate==1'],
    seats_held: [`count==${SEATS}`],
    refused_as_full: [`count==${STUDENTS.length - SEATS}`],
  },
};

export function setup() {
  const warmupSectionId = openSection('warmup', STUDENTS.length);
  const contendedSectionId = openSection('contended', SEATS);
  return { warmupSectionId, contendedSectionId, contentionStartsAtMillis: Date.now() + WARMUP_SECONDS * 1000 };
}

export default function (run) {
  const student = STUDENTS[exec.scenario.iterationInTest];

  const warmup = holdSeat(run.warmupSectionId, student, 'warmup');
  check(warmup, { 'the warm-up seat is held (201)': (r) => r.status === 201 });

  waitForContention(run.contentionStartsAtMillis);

  const contended = holdSeat(run.contendedSectionId, student, 'measure');
  const isHeld = contended.status === 201;
  const isRefusedAsFull = contended.status === 409 && contended.json('code') === 'SECTION_FULL';
  seatsHeld.add(isHeld ? 1 : 0);
  refusedAsFull.add(isRefusedAsFull ? 1 : 0);
  check(contended, { 'a seat is held (201) or the section is full (409)': () => isHeld || isRefusedAsFull });
}

export function teardown(run) {
  const response = http.get(`${GATEWAY_URL}/api/seat-inventory/sections/${run.contendedSectionId}`, {
    headers: { Authorization: `Bearer ${STUDENTS[0].token}` },
    tags: { phase: 'teardown' },
  });
  check(response, { 'the section has no seats left': (r) => r.status === 200 && r.json('seatsLeft') === 0 });
}

function openSection(name, capacity) {
  const response = http.post(
    `${SEAT_INVENTORY_URL}/api/v1/seat-inventory/sections`,
    JSON.stringify({ code: `load-${RUN_ID}-${name}`, title: 'Load test section', capacity }),
    {
      headers: { 'Content-Type': 'application/json', 'X-Internal-Gateway-Secret': GATEWAY_SECRET },
      tags: { phase: 'setup' },
    },
  );
  if (response.status !== 201) {
    throw new Error(`Opening section ${name} answered ${response.status}: ${response.body}`);
  }
  return response.json('sectionId');
}

function holdSeat(sectionId, student, phase) {
  return http.post(`${GATEWAY_URL}/api/seat-inventory/sections/${sectionId}/holds`, null, {
    headers: { Authorization: `Bearer ${student.token}` },
    tags: { phase },
  });
}

// Without a common start, the first students take every seat before the last ones ask, and nobody contends.
function waitForContention(startsAtMillis) {
  const remainingMillis = startsAtMillis - Date.now();
  if (remainingMillis <= 0) {
    exec.test.abort('The warm-up outlasted WARMUP_SECONDS, so the students did not start together; raise it');
  }
  sleep(remainingMillis / 1000);
}
