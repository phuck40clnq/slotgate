/** Asks Cloudflare whether a captcha token is good. The routes depend on this type only, as they do for tickets. */
export type VerifyCaptcha = (token: string) => Promise<boolean>;

/** Cloudflare cannot tell whether a token is good. The message is for the log, never for a response. */
export class CaptchaUnavailableError extends Error {
  override name = 'CaptchaUnavailableError';
}

/** Where Cloudflare Turnstile checks tokens, and the secret key of the widget that gave them. */
export interface CaptchaVerifierConfig {
  readonly siteverifyUrl: string;
  readonly secretKey: string;
  readonly timeoutMs: number;
}

interface Verdict {
  readonly success: boolean;
  readonly 'error-codes'?: readonly unknown[];
}

// The secret key is wrong or Cloudflare failed, so the answer says nothing about the token.
const codesNotAboutTheToken = ['missing-input-secret', 'invalid-input-secret', 'internal-error'];

/** Checks tokens with the Siteverify API of Cloudflare Turnstile. No error names the token or the secret key. */
export function createCaptchaVerifier({ siteverifyUrl, secretKey, timeoutMs }: CaptchaVerifierConfig): VerifyCaptcha {
  return async (token) => {
    const response = await fetch(siteverifyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: secretKey, response: token }),
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    }).catch((error: unknown) => {
      throw new CaptchaUnavailableError('Cloudflare cannot be reached', { cause: error });
    });
    const body: unknown = await response.json().catch(() => undefined);
    if (!isVerdict(body)) {
      throw new CaptchaUnavailableError(`Cloudflare answered ${response.status} without a verdict`);
    }
    const failure = codesNotAboutTheToken.find((code) => body['error-codes']?.includes(code));
    if (failure !== undefined) {
      throw new CaptchaUnavailableError(`Cloudflare answered ${failure}`);
    }
    return body.success;
  };
}

function isVerdict(body: unknown): body is Verdict {
  const { success, 'error-codes': codes } = (body ?? {}) as Partial<Record<keyof Verdict, unknown>>;
  return typeof success === 'boolean' && (codes === undefined || Array.isArray(codes));
}
