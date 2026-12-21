import type {
  RequestOptions,
  SeatCountsEvent,
  SeatHold,
  SectionList,
  SlotGateClient,
  StudentHoldList,
} from '@slotgate/sdk';

type Answer<T> = { readonly value: T | Promise<T> } | { readonly error: Error } | 'pending';

/** An SDK client written by hand for page tests: each call takes the next answer queued for it. */
export class FakeSlotGateClient implements SlotGateClient {
  readonly reservedSections: string[] = [];
  readonly confirmedHolds: string[] = [];
  readonly #sectionAnswers: Answer<SectionList>[] = [];
  readonly #holdAnswers: Answer<SeatHold>[] = [];
  readonly #confirmAnswers: Answer<SeatHold>[] = [];
  readonly #studentHoldAnswers: Answer<StudentHoldList>[] = [];
  #serverTime = Date.parse('2026-11-27T10:00:00.000Z');

  /** Answers with these sections, once they settle when a test passes a promise. */
  listsSections(sections: SectionList | Promise<SectionList>): void {
    this.#sectionAnswers.push({ value: sections });
  }

  failsWith(error: Error): void {
    this.#sectionAnswers.push({ error });
  }

  staysPending(): void {
    this.#sectionAnswers.push('pending');
  }

  /** Answers with this hold, once it settles when a test passes a promise. */
  holdsSeat(hold: SeatHold | Promise<SeatHold>): void {
    this.#holdAnswers.push({ value: hold });
  }

  failsToHoldWith(error: Error): void {
    this.#holdAnswers.push({ error });
  }

  holdStaysPending(): void {
    this.#holdAnswers.push('pending');
  }

  confirmsHold(hold: SeatHold): void {
    this.#confirmAnswers.push({ value: hold });
  }

  failsToConfirmWith(error: Error): void {
    this.#confirmAnswers.push({ error });
  }

  confirmStaysPending(): void {
    this.#confirmAnswers.push('pending');
  }

  listsStudentHolds(holds: StudentHoldList): void {
    this.#studentHoldAnswers.push({ value: holds });
  }

  failsToListHoldsWith(error: Error): void {
    this.#studentHoldAnswers.push({ error });
  }

  studentHoldsStayPending(): void {
    this.#studentHoldAnswers.push('pending');
  }

  /** Sets the time that `serverNow` returns, as the `Date` header of an answer would. */
  setServerTime(time: string): void {
    this.#serverTime = Date.parse(time);
  }

  listSections(_options?: RequestOptions): Promise<SectionList> {
    return settle(this.#sectionAnswers.shift());
  }

  /** A stream that stays open without an event, since no page reads it. */
  streamSeatCounts(_options?: RequestOptions): AsyncIterable<SeatCountsEvent> {
    return { [Symbol.asyncIterator]: () => ({ next: () => new Promise(() => {}) }) };
  }

  reserveSeat(sectionId: string, _options?: RequestOptions): Promise<SeatHold> {
    this.reservedSections.push(sectionId);
    return settle(this.#holdAnswers.shift());
  }

  confirmSeatHold(_sectionId: string, holdId: string, _options?: RequestOptions): Promise<SeatHold> {
    this.confirmedHolds.push(holdId);
    return settle(this.#confirmAnswers.shift());
  }

  listStudentHolds(_options?: RequestOptions): Promise<StudentHoldList> {
    return settle(this.#studentHoldAnswers.shift());
  }

  serverNow(): Date {
    return new Date(this.#serverTime);
  }
}

function settle<T>(answer: Answer<T> | undefined): Promise<T> {
  if (answer === undefined) {
    return Promise.reject(new Error('The fake client has no answer left'));
  }
  if (answer === 'pending') {
    return new Promise(() => {});
  }
  return 'error' in answer ? Promise.reject(answer.error) : Promise.resolve(answer.value);
}
