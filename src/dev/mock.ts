export interface MockUser {
  id: number;
  first_name: string;
  username?: string;
  role: 'client' | 'admin';
}

const STORAGE_KEY = 'shawwerma_dev_mock_user';

export let activeMockUser: MockUser | null = null;

export function setupMock(): MockUser | null {
  const params = new URLSearchParams(window.location.search);
  const mockParam = params.get('mock');
  const themeParam = params.get('theme');

  if (themeParam === 'dark') {
    document.documentElement.style.setProperty('--tg-theme-bg-color', '#18222d');
    document.documentElement.style.setProperty('--tg-theme-text-color', '#ffffff');
    document.documentElement.style.setProperty('--tg-theme-secondary-bg-color', '#23303d');
    document.documentElement.style.setProperty('--tg-theme-hint-color', '#8fa1b3');
    document.documentElement.style.setProperty('--tg-theme-button-color', '#2ea6ff');
  }

  if (mockParam === 'off') {
    sessionStorage.removeItem(STORAGE_KEY);
    activeMockUser = null;
    console.info('[DEV MOCK] Выключен');
    return null;
  }

  if (mockParam === 'client') {
    const user: MockUser = {
      id: 111111,
      first_name: 'Клиент',
      username: 'mock_client',
      role: 'client',
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    activeMockUser = user;
    console.info('[DEV MOCK] Включена роль клиента (ID 111111)');
    return user;
  }

  if (mockParam === 'admin') {
    const user: MockUser = {
      id: 999999,
      first_name: 'Оператор',
      username: 'mock_admin',
      role: 'admin',
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    activeMockUser = user;
    console.info('[DEV MOCK] Включена роль оператора (ID 999999)');
    return user;
  }

  const saved = sessionStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      activeMockUser = JSON.parse(saved) as MockUser;
      console.info('[DEV MOCK] Восстановлена роль:', activeMockUser.role);
      return activeMockUser;
    } catch {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  }

  return null;
}
