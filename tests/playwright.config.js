import { defineConfig } from '@playwright/test';

// TARGET=emulator (default): the app is served locally and talks to the
// Firebase emulators, so no real data or quota is touched.
// TARGET=prod: runs against the published site and the real Firebase project.
const target = process.env.TARGET === 'prod' ? 'prod' : 'emulator';
const LOCAL_PORT = 5510;

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.js',
  timeout: 900_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: target === 'prod' ? 'https://surtiweb.web.app' : `http://127.0.0.1:${LOCAL_PORT}`,
    viewport: { width: 393, height: 852 }, // phone-sized, like real customers
  },
  webServer:
    target === 'emulator'
      ? {
          command: `python3 -m http.server ${LOCAL_PORT} --bind 127.0.0.1 --directory ..`,
          url: `http://127.0.0.1:${LOCAL_PORT}/index.html`,
          reuseExistingServer: true,
        }
      : undefined,
});
