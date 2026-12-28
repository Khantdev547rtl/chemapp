'use client';

export interface AutoAlarmConfig {
  enabled: boolean;
  hour: number;
  minute: number;
  lastAutoSetDate: string;
  lastNotifiedSlot: string;
  outOfAppAlerts: boolean;
}

const ALARM_KEY = 'ttpt-auto-alarm-v1';

export function getDefaultAutoAlarm(dateStr = '2026-01-01'): AutoAlarmConfig {
  return {
    enabled: true,
    hour: 20,
    minute: 0,
    lastAutoSetDate: dateStr,
    lastNotifiedSlot: '',
    outOfAppAlerts: true,
  };
}

export function loadAndAutoSetAlarm(dateStr?: string): AutoAlarmConfig {
  if (typeof window === 'undefined') return getDefaultAutoAlarm(dateStr);

  try {
    const raw = localStorage.getItem(ALARM_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<AutoAlarmConfig>) : {};
    const config: AutoAlarmConfig = {
      ...getDefaultAutoAlarm(dateStr ?? parsed.lastAutoSetDate ?? '2026-01-01'),
      ...parsed,
      enabled: true,
      hour: typeof parsed.hour === 'number' ? parsed.hour : 20,
      minute: typeof parsed.minute === 'number' ? parsed.minute : 0,
      lastAutoSetDate: dateStr ?? parsed.lastAutoSetDate ?? '2026-01-01',
      outOfAppAlerts: parsed.outOfAppAlerts !== false,
    };
    localStorage.setItem(ALARM_KEY, JSON.stringify(config));
    return config;
  } catch {
    return getDefaultAutoAlarm(dateStr);
  }
}

export function saveAlarmConfig(config: AutoAlarmConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ALARM_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export async function requestOutOfAppNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function sendRealtimeOutOfAppNotification(
  title: string,
  body: string,
  tag = 'ttpt-study-alert'
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          tag,
          icon: '/favicon.ico',
        });
        return;
      }
    }
    new Notification(title, { body, tag });
  } catch {
    // ignore notification errors in restricted contexts
  }
}
