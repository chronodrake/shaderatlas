import 'dotenv/config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 12_000 },
  use: {
    baseURL: process.env.TEST_BASE_URL || 'http://localhost:3000',
    trace: 'retain-on-failure',
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
      args:
        process.env.TEST_DISABLE_WEBGPU === '1'
          ? ['--disable-dawn', '--disable-webgpu']
          : ['--enable-unsafe-webgpu'],
    },
  },
});
