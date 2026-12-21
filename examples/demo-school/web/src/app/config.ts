/** The settings the pages read once, at start-up. */
export interface AppConfig {
  readonly slotGateUrl: string;
  /** The public key of the Turnstile widget on the sign-in page; without one the captcha is off. */
  readonly turnstileSiteKey: string | undefined;
}

const localGateway = 'http://localhost:8080';

export function readConfig(env: {
  readonly VITE_SLOTGATE_URL?: string | undefined;
  readonly VITE_TURNSTILE_SITE_KEY?: string | undefined;
}): AppConfig {
  return {
    slotGateUrl: env.VITE_SLOTGATE_URL || localGateway,
    turnstileSiteKey: env.VITE_TURNSTILE_SITE_KEY || undefined,
  };
}
