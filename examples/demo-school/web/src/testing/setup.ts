import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Testing Library cleans up by itself only when the test runner exposes globals, which these tests do not.
afterEach(() => {
  cleanup();
});
