import { defineConfig } from 'vitest/config';

// 상위 폴더(RisuAI 본체)의 설정을 따라가지 않도록 독립 설정을 둔다.
export default defineConfig({
  root: __dirname,
  test: { include: ['test/**/*.test.ts'], environment: 'node' },
});
