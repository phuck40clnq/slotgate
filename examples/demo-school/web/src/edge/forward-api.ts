/**
 * Sends a request of the pages to the server of the demo school and hands its answer back unchanged. The browser then
 * sees one address for both, so it keeps sending the session cookie, which is `SameSite=Strict` (ADR-0020).
 */
export function forwardToSchoolServer(request: Request, schoolServerUrl: string): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  const target = new URL(schoolServerUrl);
  target.pathname = pathname;
  target.search = search;
  // The browser follows a redirect itself, so that this function never sends the cookie to another address.
  return fetch(new Request(target, request), { redirect: 'manual' });
}
