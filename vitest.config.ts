import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Lets the request-timeout regression test force garbage collection.
    execArgv: ['--expose-gc'],
  },
});
