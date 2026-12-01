window.addEventListener("beforeinstallprompt", event => { event.preventDefault(); window.__legendWarsInstallPrompt = event; });
const nativeShell = window.LEGEND_WARS_NATIVE_BUILD === true
  || (() => { try { return window.Capacitor?.isNativePlatform?.() === true; } catch { return false; } })();
if (!nativeShell && "serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/service-worker.js").catch(() => {}));
}
