/* PWA 注册与安装提示。 */
(function (global) {
  'use strict';
  let deferredPrompt = null;
  global.addEventListener('beforeinstallprompt', function (event) { event.preventDefault(); deferredPrompt = event; global.dispatchEvent(new CustomEvent('pwa:installable')); });
  global.addEventListener('appinstalled', function () { deferredPrompt = null; global.dispatchEvent(new CustomEvent('pwa:installed')); });
  global.PWA = {
    register: async function () {
      if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return false;
      try { await navigator.serviceWorker.register('./sw.js'); return true; } catch (error) { console.warn('[PWA] 注册失败', error); return false; }
    },
    canPrompt: function () { return !!deferredPrompt; },
    promptInstall: async function () {
      if (!deferredPrompt) return false;
      deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; return true;
    },
    subscribe: function (fn) { global.addEventListener('pwa:installable', fn); return function () { global.removeEventListener('pwa:installable', fn); }; }
  };
})(window);
