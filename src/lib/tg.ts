export function getTelegramWebApp() {
  return window.Telegram?.WebApp;
}

export const inTelegram = Boolean(
  typeof window !== 'undefined' && window.Telegram?.WebApp?.initData
);

export function initTelegramApp() {
  const tg = getTelegramWebApp();
  if (!tg) return;
  tg.ready();
  tg.expand();
  try {
    tg.setHeaderColor?.('#09090b');
    tg.setBackgroundColor?.('#09090b');
  } catch {
    // Ignore on older Telegram WebApp clients
  }
}

export function hapticImpact(style: 'light' | 'medium' | 'heavy' = 'light') {
  try {
    getTelegramWebApp()?.HapticFeedback?.impactOccurred(style);
  } catch {
    // Ignore outside Telegram
  }
}

export function hapticSuccess() {
  try {
    getTelegramWebApp()?.HapticFeedback?.notificationOccurred('success');
  } catch {
    // Ignore outside Telegram
  }
}

export function getInitData(): string {
  return getTelegramWebApp()?.initData ?? '';
}

const DEV_MOCK_STORAGE_KEY = 'shawwerma_dev_mock_user';

export function getAuthHeader(): string | null {
  const initData = getInitData();
  if (initData) {
    return `tma ${initData}`;
  }

  if (import.meta.env.DEV && !inTelegram && typeof window !== 'undefined') {
    const rawMock = window.sessionStorage.getItem(DEV_MOCK_STORAGE_KEY);
    if (rawMock) {
      return `mock ${encodeURIComponent(rawMock)}`;
    }
  }

  return null;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const initData = getInitData();
  const authHeader = getAuthHeader();
  const headers = new Headers(init?.headers);

  if (authHeader) {
    headers.set('Authorization', authHeader);
  }
  if (initData) {
    headers.set('x-telegram-init-data', initData);
  }
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === 'string' ? data.error : `Ошибка запроса (${res.status})`
    );
  }

  return data as T;
}
