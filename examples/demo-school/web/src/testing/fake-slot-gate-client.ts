import type { RequestOptions, SeatHold, SectionList, SlotGateClient, StudentHoldList } from '@slotgate/sdk';

type Answer = { readonly sections: SectionList } | { readonly error: Error } | 'pending';

/** An SDK client written by hand for page tests: each call takes the next queued answer. */
export class FakeSlotGateClient implements SlotGateClient {
  readonly #answers: Answer[] = [];

  listsSections(sections: SectionList): void {
    this.#answers.push({ sections });
  }

  failsWith(error: Error): void {
    this.#answers.push({ error });
  }

  staysPending(): void {
    this.#answers.push('pending');
  }

  listSections(_options?: RequestOptions): Promise<SectionList> {
    const answer = this.#answers.shift();
    if (answer === undefined) {
      return Promise.reject(new Error('The fake client has no answer left'));
    }
    if (answer === 'pending') {
      return new Promise(() => {});
    }
    return 'error' in answer ? Promise.reject(answer.error) : Promise.resolve(answer.sections);
  }

  // No page holds a seat yet, so these calls have no answer to give.
  reserveSeat(_sectionId: string, _options?: RequestOptions): Promise<SeatHold> {
    return Promise.reject(new Error('The fake client has no answer left'));
  }

  listStudentHolds(_options?: RequestOptions): Promise<StudentHoldList> {
    return Promise.reject(new Error('The fake client has no answer left'));
  }

  serverNow(): Date {
    return new Date('2026-11-27T10:00:00.000Z');
  }
}
