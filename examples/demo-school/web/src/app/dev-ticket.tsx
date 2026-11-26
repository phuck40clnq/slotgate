import { createContext, type FormEvent, type ReactNode, useContext, useMemo, useState } from 'react';

const storageKey = 'demo-school.dev-ticket';

/** Keeps a development ticket for one browser tab, until the demo school's server issues tickets. */
export interface DevTicketStore {
  read(): string | undefined;
  save(ticket: string): void;
  forget(): void;
}

export function sessionDevTicketStore(storage: Storage): DevTicketStore {
  return {
    read: () => storage.getItem(storageKey) ?? undefined,
    save: (ticket) => storage.setItem(storageKey, ticket),
    forget: () => storage.removeItem(storageKey),
  };
}

/** The `getTicket` of the SDK: the stored ticket, or a rejection when there is none. */
export function ticketFrom(store: DevTicketStore): () => Promise<string> {
  return async () => {
    const ticket = store.read();
    if (ticket === undefined) {
      throw new Error('No development ticket is stored');
    }
    return ticket;
  };
}

interface DevTicketState {
  readonly ticket: string | undefined;
  readonly save: (ticket: string) => void;
  readonly forget: () => void;
}

const DevTicketContext = createContext<DevTicketState | undefined>(undefined);

export function DevTicketProvider({
  store,
  children,
}: {
  readonly store: DevTicketStore;
  readonly children: ReactNode;
}) {
  const [ticket, setTicket] = useState(() => store.read());
  const state = useMemo<DevTicketState>(
    () => ({
      ticket,
      save: (next) => {
        store.save(next);
        setTicket(next);
      },
      forget: () => {
        store.forget();
        setTicket(undefined);
      },
    }),
    [store, ticket],
  );
  return <DevTicketContext value={state}>{children}</DevTicketContext>;
}

export function useDevTicket(): DevTicketState {
  const state = useContext(DevTicketContext);
  if (state === undefined) {
    throw new Error('useDevTicket is called outside a DevTicketProvider');
  }
  return state;
}

/** Shows its children once a ticket is stored, and the form to paste one before that. */
export function RequireDevTicket({ children }: { readonly children: ReactNode }) {
  const { ticket } = useDevTicket();
  return ticket === undefined ? <DevTicketForm /> : children;
}

function DevTicketForm() {
  const { save } = useDevTicket();
  const [draft, setDraft] = useState('');
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ticket = draft.trim();
    if (ticket === '') {
      return;
    }
    save(ticket);
  };
  return (
    <form className="dev-ticket" onSubmit={submit} aria-labelledby="dev-ticket-heading">
      <h1 id="dev-ticket-heading">Vé thử</h1>
      <p>Trường Demo chưa có máy chủ cấp vé. Dán vé thử (token dev) để gọi Slot Gate.</p>
      <label>
        Vé thử
        <textarea value={draft} onChange={(event) => setDraft(event.target.value)} required rows={4} />
      </label>
      <button type="submit">Dùng vé này</button>
    </form>
  );
}
