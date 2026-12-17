(function () {
  'use strict';

  const desktop = window.__ariaDesktop;
  const android = window.__ariaAndroid;
  const pending = new Map();
  const listeners = new Set();
  let nextId = 1;

  function emit(payload) {
    for (const listener of [...listeners]) {
      try { listener(payload); } catch (error) { console.error('[aria] event listener failed', error); }
    }
  }

  window.__ariaBridgeResolve = function (id, payload) {
    const item = pending.get(Number(id));
    if (!item) return;
    pending.delete(Number(id));
    if (payload && payload.ok) item.resolve(payload.data);
    else {
      const error = new Error(payload?.error?.message || '操作失败，请稍后重试。');
      error.code = payload?.error?.code || 'UNKNOWN';
      item.reject(error);
    }
  };

  window.__ariaEmit = function (payload) {
    if (payload && payload.type === 'debug') console.log('[aria native]', payload.message);
    emit(payload);
  };

  if (desktop) desktop.onEvent((payload) => emit(payload));

  window.AriaHost = {
    platform: desktop ? 'desktop' : (android ? 'android' : 'browser'),
    async invoke(method, params = {}) {
      if (desktop) {
        const response = await desktop.invoke(method, params);
        if (!response || !response.ok) {
          const error = new Error(response?.error?.message || '操作失败，请稍后重试。');
          error.code = response?.error?.code || 'UNKNOWN';
          throw error;
        }
        return response.data;
      }
      if (android) {
        return new Promise((resolve, reject) => {
          const id = nextId++;
          pending.set(id, { resolve, reject });
          try {
            android.postMessage(JSON.stringify({ id, method, params }));
          } catch (error) {
            pending.delete(id);
            reject(error);
          }
        });
      }
      throw new Error('当前环境不支持此操作。');
    },
    onEvent(callback) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    windowControl(action) {
      if (desktop) desktop.windowControl(action);
    },
    windowTheme(theme) {
      if (desktop) desktop.windowTheme(theme);
    },
  };
})();
