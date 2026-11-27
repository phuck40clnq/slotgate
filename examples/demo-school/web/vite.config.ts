import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Port 3000 serves the default origin of the gateway's CORS_ALLOWED_ORIGINS.
const port = 3000;

export default defineConfig({
  plugins: [react()],
  // Only the calls to the demo school's own server go through the proxy; the SDK calls the gateway across origins.
  server: { port, strictPort: true, proxy: { '/api': 'http://localhost:3001' } },
  preview: { port, strictPort: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/testing/setup.ts'],
  },
});
