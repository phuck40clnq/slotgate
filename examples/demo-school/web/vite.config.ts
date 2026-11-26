import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Port 3000 serves the default origin of the gateway's CORS_ALLOWED_ORIGINS.
const port = 3000;

export default defineConfig({
  plugins: [react()],
  server: { port, strictPort: true },
  preview: { port, strictPort: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/testing/setup.ts'],
  },
});
