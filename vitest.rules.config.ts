import { defineConfig } from 'vitest/config';

// Only the Firestore rules tests; they need the emulator, which `npm run test:rules` starts.
export default defineConfig({ test: { environment: 'node', include: ['tests/firestore/**/*.test.ts'], testTimeout: 20000 } });
