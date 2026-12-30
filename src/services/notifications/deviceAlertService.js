const PREFS_KEY = 'raupp_alert_prefs_v1';

export const DEFAULT_ALERT_PREFS = {
  enabled: true,
  sound: true,
  vibrate: true,
  onlyHighPriority: false,
  onlySelectedCity: false
};

export function loadAlertPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_ALERT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_ALERT_PREFS,
      ...(parsed && typeof parsed === 'object' ? parsed : {})
    };
  } catch {
    return { ...DEFAULT_ALERT_PREFS };
  }
}

export function saveAlertPrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function getNotificationSupport() {
  if (typeof window === 'undefined') {
    return { supported: false, permission: 'unsupported', isIOSBrowser: false };
  }

  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS =
    /iphone|ipad|ipod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  const hasNotificationApi = 'Notification' in window;
  return {
    supported: hasNotificationApi,
    permission: hasNotificationApi ? window.Notification.permission : 'unsupported',
    isIOSBrowser: isIOS && !isStandalone
  };
}

export async function requestDeviceNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return window.Notification.permission || 'denied';
  }
}

export function playAlertChime(urgent = false) {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = urgent
      ? [
          { freq: 880, start: 0, dur: 0.14 },
          { freq: 1174.66, start: 0.16, dur: 0.14 },
          { freq: 1318.51, start: 0.32, dur: 0.22 }
        ]
      : [
          { freq: 783.99, start: 0, dur: 0.14 },
          { freq: 1046.5, start: 0.16, dur: 0.2 }
        ];

    notes.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);

      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.22, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // AudioContext pode ser bloqueado antes da interação do usuário
  }
}

export function triggerDeviceVibration(urgent = false) {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    navigator.vibrate(urgent ? [260, 90, 260, 90, 340] : [200, 90, 200]);
  } catch {
    // ignore unsupported vibration errors
  }
}

export async function dispatchDeviceAlert({
  title,
  body,
  tag = 'raupp-os-alert',
  urgent = false,
  sound = true,
  vibrate = true
}) {
  if (sound) {
    playAlertChime(urgent);
  }
  if (vibrate) {
    triggerDeviceVibration(urgent);
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { deliveredNative: false, reason: 'unsupported' };
  }

  if (window.Notification.permission !== 'granted') {
    return { deliveredNative: false, reason: window.Notification.permission };
  }

  const options = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    renotify: true,
    vibrate: urgent ? [260, 90, 260, 90, 340] : [200, 90, 200],
    requireInteraction: urgent,
    data: { url: '/' }
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return { deliveredNative: true, via: 'serviceWorker' };
      }
    }
  } catch {
    // Fallback para Notification API direta abaixo
  }

  try {
    const notif = new window.Notification(title, options);
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
    return { deliveredNative: true, via: 'window' };
  } catch {
    return { deliveredNative: false, reason: 'blocked' };
  }
}
