import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { expect, afterEach } from 'bun:test';

// Setup DOM Environment before importing testing-library
GlobalRegistrator.register();

const jestDomMatchers = await import('@testing-library/jest-dom/matchers');
const { cleanup } = await import('@testing-library/react');

// Add testing-library custom matchers to bun:test
expect.extend(
  jestDomMatchers as unknown as Parameters<typeof expect.extend>[0],
);

// Auto-cleanup DOM after each test to prevent document leaking across tests
afterEach(() => {
  cleanup();
});

