import type { QueryClient } from '@tanstack/react-query';
import type { SchoolServer } from './school-server.ts';

export const ticketKey = ['ticket'] as const;

// A new ticket is asked for this long before the current one expires, so that no call leaves with an expired one.
const refreshMarginMs = 30_000;

/** The `getTicket` of the SDK: the student's ticket, kept in the query cache until shortly before it expires. */
export function ticketFrom(queryClient: QueryClient, server: SchoolServer): () => Promise<string> {
  return async () => {
    const issued = await queryClient.fetchQuery({
      queryKey: ticketKey,
      queryFn: ({ signal }) => server.issueTicket(signal),
      staleTime: (query) => {
        const ticket = query.state.data;
        return ticket === undefined ? 0 : Date.parse(ticket.expiresAt) - refreshMarginMs - query.state.dataUpdatedAt;
      },
    });
    return issued.ticket;
  };
}
