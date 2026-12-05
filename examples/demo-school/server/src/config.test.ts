import { describe, expect, it } from 'vitest';
import { readConfig } from './config.ts';

describe('readConfig', () => {
  it('runs locally on the defaults of .env.example', () => {
    const config = readConfig({});

    expect(config).toEqual({
      host: '127.0.0.1',
      port: 3001,
      secureCookie: false,
      devTicketsFile: 'dev-tickets.json',
    });
  });

  it('takes the values that the environment sets', () => {
    const config = readConfig({
      HOST: '0.0.0.0',
      PORT: '4000',
      COOKIE_SECURE: 'true',
      DEV_TICKETS_FILE: '/run/t.json',
    });

    expect(config).toEqual({ host: '0.0.0.0', port: 4000, secureCookie: true, devTicketsFile: '/run/t.json' });
  });

  it.each([
    ['a port that is not a number', { PORT: 'three thousand' }, 'PORT'],
    ['a port out of range', { PORT: '70000' }, 'PORT'],
    ['a cookie flag that is not a boolean', { COOKIE_SECURE: 'yes' }, 'COOKIE_SECURE'],
    ['an empty ticket file', { DEV_TICKETS_FILE: ' ' }, 'DEV_TICKETS_FILE'],
  ])('stops the start-up on %s', (_case, env, variable) => {
    const reading = () => readConfig(env);

    expect(reading).toThrow(variable);
  });
});
