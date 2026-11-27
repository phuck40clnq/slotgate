/** What the server reads from the environment once, at start-up (TS-31). */
export interface ServerConfig {
  readonly host: string;
  readonly port: number;
  /** Marks the session cookie `Secure`, so that a browser sends it over HTTPS only. */
  readonly secureCookie: boolean;
  /** The temporary ticket file of `createDevTicketIssuer`. */
  readonly devTicketsFile: string;
}

/**
 * Reads the configuration, with the defaults of `.env.example` for a local run.
 *
 * @throws {Error} Listing every variable that is set to an invalid value, so that the server does not start.
 */
export function readConfig(env: Readonly<Record<string, string | undefined>>): ServerConfig {
  const problems: string[] = [];
  const port = Number(env.PORT ?? '3001');
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    problems.push(`PORT must be a port number, not ${env.PORT}`);
  }
  const secure = env.COOKIE_SECURE ?? 'false';
  if (secure !== 'true' && secure !== 'false') {
    problems.push(`COOKIE_SECURE must be true or false, not ${secure}`);
  }
  const devTicketsFile = env.DEV_TICKETS_FILE ?? 'dev-tickets.json';
  if (devTicketsFile.trim() === '') {
    problems.push('DEV_TICKETS_FILE must name a file');
  }
  if (problems.length > 0) {
    throw new Error(`The demo school server cannot start: ${problems.join('; ')}`);
  }
  return { host: env.HOST ?? '127.0.0.1', port, secureCookie: secure === 'true', devTicketsFile };
}
