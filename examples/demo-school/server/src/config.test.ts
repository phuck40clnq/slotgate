import { describe, expect, it } from 'vitest';
import { readConfig } from './config.ts';

const apiKey = 'sg_sandbox_made-up-for-this-test';

describe('readConfig', () => {
  it('runs locally on the defaults of .env.example and an API key', () => {
    const config = readConfig({ SLOTGATE_API_KEY: apiKey });

    expect(config).toEqual({
      host: '127.0.0.1',
      port: 3001,
      secureCookie: false,
      slotGateUrl: 'http://localhost:8080',
      slotGateApiKey: apiKey,
    });
  });

  it('takes the values that the environment sets', () => {
    const config = readConfig({
      HOST: '0.0.0.0',
      PORT: '4000',
      COOKIE_SECURE: 'true',
      SLOTGATE_URL: 'https://gateway.example.test',
      SLOTGATE_API_KEY: apiKey,
      TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
    });

    expect(config).toEqual({
      host: '0.0.0.0',
      port: 4000,
      secureCookie: true,
      slotGateUrl: 'https://gateway.example.test',
      slotGateApiKey: apiKey,
      turnstileSecretKey: '1x0000000000000000000000000000000AA',
    });
  });

  it('leaves the captcha off when its variable is empty, as in .env.example', () => {
    const config = readConfig({ SLOTGATE_API_KEY: apiKey, TURNSTILE_SECRET_KEY: '' });

    expect(config.turnstileSecretKey).toBeUndefined();
  });

  it.each([
    ['a port that is not a number', { PORT: 'three thousand' }, 'PORT'],
    ['a port out of range', { PORT: '70000' }, 'PORT'],
    ['a cookie flag that is not a boolean', { COOKIE_SECURE: 'yes' }, 'COOKIE_SECURE'],
    ['a gateway address without a scheme', { SLOTGATE_URL: 'localhost:8080' }, 'SLOTGATE_URL'],
    ['a gateway on another machine without https', { SLOTGATE_URL: 'http://gateway.example.test' }, 'SLOTGATE_URL'],
    ['no API key', { SLOTGATE_API_KEY: undefined }, 'SLOTGATE_API_KEY'],
  ])('stops the start-up on %s', (_case, env, variable) => {
    const reading = () => readConfig({ SLOTGATE_API_KEY: apiKey, ...env });

    expect(reading).toThrow(variable);
  });

  it('never names a malformed API key in the error', () => {
    const reading = () => readConfig({ SLOTGATE_API_KEY: 'pasted-in-the-wrong-place' });

    expect(reading).toThrow('SLOTGATE_API_KEY');
    expect(reading).not.toThrow('pasted-in-the-wrong-place');
  });
});
