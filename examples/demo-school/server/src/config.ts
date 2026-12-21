/** What the server reads from the environment once, at start-up (TS-31). */
export interface ServerConfig {
  readonly host: string;
  readonly port: number;
  /** Marks the session cookie `Secure`, so that a browser sends it over HTTPS only. */
  readonly secureCookie: boolean;
  /** The Slot Gate gateway, which issues the student tickets. */
  readonly slotGateUrl: string;
  /** The API key of the school at Slot Gate, a secret. */
  readonly slotGateApiKey: string;
  /** The secret key of the Turnstile widget on the sign-in page; without one the captcha is off. */
  readonly turnstileSecretKey: string | undefined;
}

/**
 * Reads the configuration, with the defaults of `.env.example` for a local run. Only the API key must be set.
 *
 * @throws {Error} Listing every variable that is missing or invalid, so that the server does not start.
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
  const slotGateUrl = env.SLOTGATE_URL ?? 'http://localhost:8080';
  if (!keepsTheKeyPrivate(URL.parse(slotGateUrl))) {
    problems.push(`SLOTGATE_URL must be an https address, or an http one on localhost, not ${slotGateUrl}`);
  }
  const slotGateApiKey = env.SLOTGATE_API_KEY ?? '';
  if (!/^sg_(sandbox|live)_/.test(slotGateApiKey)) {
    // The value stays out of the message, which the log keeps.
    problems.push('SLOTGATE_API_KEY must be an API key of Slot Gate');
  }
  if (problems.length > 0) {
    throw new Error(`The demo school server cannot start: ${problems.join('; ')}`);
  }
  return {
    host: env.HOST ?? '127.0.0.1',
    port,
    secureCookie: secure === 'true',
    slotGateUrl,
    slotGateApiKey,
    turnstileSecretKey: env.TURNSTILE_SECRET_KEY || undefined,
  };
}

/** Every request for a ticket carries the API key, so only one that stays on this machine may go unencrypted. */
function keepsTheKeyPrivate(url: URL | null): boolean {
  return url?.protocol === 'https:' || (url?.protocol === 'http:' && url.hostname === 'localhost');
}
