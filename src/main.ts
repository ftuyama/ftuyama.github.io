import './style.css';

import { initCriticalApp, initDeferredApp } from './home';

document.addEventListener('DOMContentLoaded', () => {
  initCriticalApp();

  const startNonCriticalWork = () => {
    initDeferredApp();
  };

  const idleWindow = window as Window & {
    requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  };

  if (typeof idleWindow.requestIdleCallback === 'function') {
    idleWindow.requestIdleCallback(startNonCriticalWork, { timeout: 1200 });
    return;
  }

  window.setTimeout(startNonCriticalWork, 300);
});
