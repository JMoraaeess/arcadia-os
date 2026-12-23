// ============================================================================
// Arcadia OS — Native Windows Android (WSA / ADB) Bridge Client
// Connects https://arcadia-os.vercel.app <-> http://127.0.0.1:8765
// ============================================================================

const ArcadiaBridge = (() => {
  const BRIDGE_URL = 'http://127.0.0.1:8765';
  let state = {
    online: false,
    adbFound: false,
    wsaInstalled: false,
    androidConnected: false,
    device: null,
    installedPackages: new Set(),
    hint: null
  };
  let listeners = [];

  function onChange(fn) {
    listeners.push(fn);
  }

  function notify() {
    for (const fn of listeners) {
      try { fn(state); } catch (_) {}
    }
  }

  async function checkStatus() {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1800);
      const res = await fetch(`${BRIDGE_URL}/api/status`, {
        method: 'GET',
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error('Bridge error');
      const data = await res.json();
      const changed =
        state.online !== true ||
        state.androidConnected !== Boolean(data.androidConnected) ||
        state.installedPackages.size !== (data.installedPackages || []).length;

      state = {
        online: true,
        adbFound: Boolean(data.adbFound),
        wsaInstalled: Boolean(data.wsaInstalled),
        androidConnected: Boolean(data.androidConnected),
        device: data.device || null,
        installedPackages: new Set(data.installedPackages || []),
        hint: data.hint || null
      };
      if (changed) notify();
      return state;
    } catch (_) {
      const wasOnline = state.online;
      state = {
        online: false,
        adbFound: false,
        wsaInstalled: false,
        androidConnected: false,
        device: null,
        installedPackages: new Set(),
        hint: null
      };
      if (wasOnline) notify();
      return state;
    }
  }

  function isAppInstalledOnAndroid(app) {
    if (!state.androidConnected || !app.packages) return false;
    return app.packages.some((pkg) => state.installedPackages.has(pkg));
  }

  async function connectAndroid(endpoint = '') {
    const res = await fetch(`${BRIDGE_URL}/api/android/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint })
    });
    const data = await res.json();
    await checkStatus();
    return data;
  }

  async function launchAndroidApp(app) {
    const res = await fetch(`${BRIDGE_URL}/api/android/launch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        packages: app.packages || [],
        autoApkSource: app.autoApkSource || null,
        apkUrl: app.apkUrl || null
      })
    });
    const data = await res.json();
    if (data.action === 'installed_and_launched') {
      await checkStatus();
    }
    return { status: res.status, ...data };
  }

  async function uploadAndInstallApk(file) {
    const buf = await file.arrayBuffer();
    const res = await fetch(`${BRIDGE_URL}/api/android/upload-apk`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Filename': encodeURIComponent(file.name)
      },
      body: buf
    });
    const data = await res.json();
    await checkStatus();
    return data;
  }

  async function installApkFromUrl(url) {
    const res = await fetch(`${BRIDGE_URL}/api/android/install-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });
    const data = await res.json();
    await checkStatus();
    return data;
  }

  async function launchSteamNative() {
    if (!state.online) return false;
    try {
      const res = await fetch(`${BRIDGE_URL}/api/pc/steam`, { method: 'POST' });
      return res.ok;
    } catch (_) {
      return false;
    }
  }

  function startPolling() {
    checkStatus();
    setInterval(checkStatus, 5000);
  }

  return {
    getState: () => state,
    onChange,
    checkStatus,
    connectAndroid,
    isAppInstalledOnAndroid,
    launchAndroidApp,
    uploadAndInstallApk,
    installApkFromUrl,
    launchSteamNative,
    startPolling
  };
})();
