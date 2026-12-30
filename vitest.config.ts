import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // tests/e2e 는 Playwright 가 돌린다.
    include: ['tests/*.test.ts'],
  },
});
