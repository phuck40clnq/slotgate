import { describe, expect, it } from 'vitest';
import { readConfig } from './config.ts';

describe('readConfig', () => {
  it.each([
    ['the configured gateway', { VITE_SLOTGATE_URL: 'https://gateway.example.edu' }, 'https://gateway.example.edu'],
    ['the local gateway when the variable is unset', {}, 'http://localhost:8080'],
    ['the local gateway when the variable is empty', { VITE_SLOTGATE_URL: '' }, 'http://localhost:8080'],
  ])('uses %s', (_case, env, slotGateUrl) => {
    const config = readConfig(env);

    expect(config.slotGateUrl).toBe(slotGateUrl);
  });
});
