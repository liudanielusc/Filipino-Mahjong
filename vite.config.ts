import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    globals: true,
    // several tests play whole seeded games; give them room on slower machines and CI runners
    testTimeout: 60_000,
  },
});
