import { afterAll } from "vitest";

// Browser APIs Ant Design uses that jsdom does not provide.
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
}

if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

if (!window.getComputedStyle.__patched) {
  const getComputedStyle = window.getComputedStyle.bind(window);
  window.getComputedStyle = (element) => getComputedStyle(element);
  window.getComputedStyle.__patched = true;
}

// Ant Design's animation timers can queue one more React task just after a
// file's last test unmounts. On a slow CI runner that task otherwise runs
// after jsdom is torn down ("window is not defined"), which fails the run.
// Let queued work finish while the window still exists.
afterAll(() => new Promise((resolve) => setTimeout(resolve, 100)));
