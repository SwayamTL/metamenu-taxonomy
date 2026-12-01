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

// jsdom doesn't scroll; the router's ScrollRestoration calls this.
window.scrollTo = () => {};

// Every test talks to an in-memory fake of the backend instead of the network,
// and starts with no saved preferences and no toasts.
import { beforeEach, vi } from 'vitest';
import { resetLocalPrefs } from '../lib/localPref';
import { resetToasts } from '../lib/toast';
import { fakeFetch, resetFakeApi } from './fakeApi';

beforeEach(() => {
  resetFakeApi();
  resetLocalPrefs();
  resetToasts();
  vi.stubGlobal('fetch', vi.fn(fakeFetch));
});
