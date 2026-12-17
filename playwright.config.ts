import { defineConfig } from '@playwright/test';

// Both CP1 specs call the fixture's global reset hook.
export default defineConfig({ workers: 1 });
