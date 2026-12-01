import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => cleanup());

// jsdom lacks these; Radix primitives call them.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};

// Every test talks to an in-memory fake of the backend instead of the network.
import { beforeEach, vi } from 'vitest';
import { fakeFetch, resetFakeApi } from './fakeApi';

beforeEach(() => {
  resetFakeApi();
  vi.stubGlobal('fetch', vi.fn(fakeFetch));
});
