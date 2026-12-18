import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  // An explicitly selected local export must still run even though Git ignores it.
  respectGitIgnore: false,
  testIgnore: ['**/node_modules/**', '**/dist/**', '**/reports/**', '**/test-results/**'],
  // The fixture exposes a global reset hook.
  workers: 1,
});
