(function () {
  'use strict';

  // Windows desktop preload bridge. The Android WebView bridge and its
  // callback globals were removed when the Windows-only client was finalized.
  const desktop = window.__ariaDesktop;
  const listeners = new Set();

  function emit(payload) {
    for (const listener of [...listeners]) {
      try { listener(payload); } catch (error) { console.error('[aria] event listener failed', error); }
    }
  }

  if (desktop) desktop.onEvent((payload) => emit(payload));

  window.AriaHost = {
    platform: desktop ? 'desktop' : 'browser',
    async invoke(method, params = {}) {
      if (!desktop) throw new Error('当前环境不支持此操作。');
      const response = await desktop.invoke(method, params);
      if (!response || !response.ok) {
        const error = new Error(response?.error?.message || '操作失败，请稍后重试。');
        error.code = response?.error?.code || 'UNKNOWN';
        throw error;
      }
      return response.data;
    },
    onEvent(callback) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    windowControl(action) {
      desktop?.windowControl(action);
    },
  };
})();
