import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';
import { describe, expect, it, onTestFinished } from 'vitest';
import { CaptchaUnavailableError, createCaptchaVerifier } from './captcha.ts';

// The public test key and the dummy token that Cloudflare documents.
const secretKey = '1x0000000000000000000000000000000AA';
const token = 'XXXX.DUMMY.TOKEN.XXXX';

/** Starts a server that stands in for the Siteverify API, and returns its address. */
async function startSiteverify(answer: (request: IncomingMessage, response: ServerResponse) => void): Promise<string> {
  const server = createServer(answer);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/siteverify`;
}

function answering(status: number, body: string) {
  return (_request: IncomingMessage, response: ServerResponse) => response.writeHead(status).end(body);
}

function refusing(errorCode: string) {
  return answering(200, JSON.stringify({ success: false, 'error-codes': [errorCode] }));
}

const verifierAt = (siteverifyUrl: string, timeoutMs = 4000) =>
  createCaptchaVerifier({ siteverifyUrl, secretKey, timeoutMs });

describe('createCaptchaVerifier', () => {
  it('sends the token with the secret key, and accepts a token that Cloudflare accepts', async () => {
    let asked: unknown;
    const siteverifyUrl = await startSiteverify(async (request, response) => {
      asked = { method: request.method, body: JSON.parse(await text(request)) };
      response.end(JSON.stringify({ success: true, 'error-codes': [] }));
    });

    const isGood = await verifierAt(siteverifyUrl)(token);

    expect(isGood).toBe(true);
    expect(asked).toEqual({ method: 'POST', body: { secret: secretKey, response: token } });
  });

  it.each(['invalid-input-response', 'timeout-or-duplicate', 'bad-request'])(
    'refuses a token that Cloudflare refuses with %s',
    async (errorCode) => {
      const verifyCaptcha = verifierAt(await startSiteverify(refusing(errorCode)));

      const isGood = await verifyCaptcha(token);

      expect(isGood).toBe(false);
    },
  );

  it.each([
    ['a wrong secret key', refusing('invalid-input-secret'), 'Cloudflare answered invalid-input-secret'],
    ['a failure of Cloudflare', refusing('internal-error'), 'Cloudflare answered internal-error'],
    ['a page instead of a verdict', answering(502, '<html>'), 'Cloudflare answered 502 without a verdict'],
    ['a body that is no verdict', answering(200, '{"success":"yes"}'), 'Cloudflare answered 200 without a verdict'],
  ])('cannot tell after %s', async (_case, answer, reason) => {
    const verifyCaptcha = verifierAt(await startSiteverify(answer));

    const verifying = verifyCaptcha(token);

    await expect(verifying).rejects.toThrow(new CaptchaUnavailableError(reason));
  });

  it('stops waiting when Cloudflare does not answer in time', async () => {
    const verifyCaptcha = verifierAt(await startSiteverify(() => undefined), 50);

    const verifying = verifyCaptcha(token);

    await expect(verifying).rejects.toThrow(new CaptchaUnavailableError('Cloudflare cannot be reached'));
  });

  it('names neither the token nor the secret key in an error', async () => {
    const verifyCaptcha = verifierAt(await startSiteverify(refusing('invalid-input-secret')));

    const error = await verifyCaptcha(token).catch((failure: unknown) => failure);

    const written = JSON.stringify(error, Object.getOwnPropertyNames(error));
    expect(error).toBeInstanceOf(CaptchaUnavailableError);
    expect([written.includes(token), written.includes(secretKey)]).toEqual([false, false]);
  });
});
