import type { VercelRequest, VercelResponse } from '@vercel/node';
import { validate, parse } from '@tma.js/init-data-node';

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface AuthUser {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  isAdmin: boolean;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function getRequestUrl(req: VercelRequest): string {
  const host =
    firstHeaderValue(req.headers['x-forwarded-host']) ??
    firstHeaderValue(req.headers.host) ??
    'localhost';
  const proto =
    firstHeaderValue(req.headers['x-forwarded-proto']) ??
    (host.startsWith('localhost') || host.startsWith('127.0.0.1') || host.startsWith('[::1]')
      ? 'http'
      : 'https');
  const rawUrl = req.url ?? '/';
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return rawUrl;
  }
  return `${proto}://${host}${rawUrl}`;
}

export function getAdminIds(): Set<number> {
  const raw = process.env.ADMIN_IDS ?? '';
  return new Set(
    raw
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0)
  );
}

export function mockAuthAllowed(reqUrl: string): boolean {
  const vercelEnv = process.env.VERCEL_ENV ?? 'development';
  let hostname = '';
  try {
    hostname = new URL(reqUrl).hostname;
  } catch {
    hostname = '';
  }
  return (
    process.env.ALLOW_MOCK_AUTH === '1' &&
    vercelEnv === 'development' &&
    LOCAL_HOSTS.has(hostname)
  );
}

export function authenticateFromHeadersAndUrl(
  authHeaderValue: string | null | undefined,
  reqUrl: string,
  fallbackInitData?: string | null
): AuthUser {
  const adminIds = getAdminIds();
  const header = (authHeaderValue ?? '').trim();

  if (header.startsWith('mock ')) {
    if (!mockAuthAllowed(reqUrl)) {
      throw new HttpError(401, 'Мок-авторизация недоступна');
    }
    let rawPayload = header.slice(5).trim();
    try {
      rawPayload = decodeURIComponent(rawPayload);
    } catch {
      // Allow plain JSON without percent-encoding as well
    }
    let parsedMock: { id?: unknown; first_name?: unknown; firstName?: unknown; username?: unknown };
    try {
      parsedMock = JSON.parse(rawPayload);
    } catch {
      throw new HttpError(401, 'Некорректный мок-токен');
    }
    const id = Number(parsedMock?.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(401, 'Некорректный ID мок-пользователя');
    }
    const firstName =
      String(parsedMock?.firstName ?? parsedMock?.first_name ?? 'User').trim() || 'User';
    return {
      id,
      firstName,
      username: typeof parsedMock?.username === 'string' ? parsedMock.username : undefined,
      isAdmin: adminIds.has(id),
    };
  }

  let initData = '';
  if (header.startsWith('tma ')) {
    initData = header.slice(4).trim();
  } else if (fallbackInitData && fallbackInitData.trim().length > 0) {
    initData = fallbackInitData.trim();
  }

  if (!initData) {
    throw new HttpError(401, 'Нет авторизации');
  }

  const botToken = process.env.BOT_TOKEN;
  if (!botToken) {
    throw new HttpError(500, 'BOT_TOKEN не настроен на сервере');
  }

  try {
    validate(initData, botToken, { expiresIn: 86400 });
  } catch {
    throw new HttpError(401, 'Неверная или просроченная подпись initData');
  }

  const parsed = parse(initData);
  const tgUser = parsed.user;
  if (!tgUser?.id) {
    throw new HttpError(401, 'Пользователь не найден в initData');
  }

  return {
    id: Number(tgUser.id),
    firstName: tgUser.first_name || 'User',
    lastName: tgUser.last_name,
    username: tgUser.username,
    isAdmin: adminIds.has(Number(tgUser.id)),
  };
}

export function requireAdminFromHeadersAndUrl(
  authHeaderValue: string | null | undefined,
  reqUrl: string,
  fallbackInitData?: string | null
): AuthUser {
  const user = authenticateFromHeadersAndUrl(authHeaderValue, reqUrl, fallbackInitData);
  if (!user.isAdmin) {
    throw new HttpError(403, 'Доступ разрешён только оператору');
  }
  return user;
}

export function authenticateRequest(req: VercelRequest): AuthUser {
  const authHeader = firstHeaderValue(req.headers.authorization);
  const fallbackHeader = firstHeaderValue(req.headers['x-telegram-init-data']);
  const fallbackBody =
    req.body && typeof req.body === 'object' && typeof (req.body as { initData?: unknown }).initData === 'string'
      ? (req.body as { initData: string }).initData
      : undefined;
  const fallbackQuery =
    typeof req.query?.initData === 'string' ? req.query.initData : undefined;

  return authenticateFromHeadersAndUrl(
    authHeader,
    getRequestUrl(req),
    fallbackHeader ?? fallbackBody ?? fallbackQuery
  );
}

export function requireAdminRequest(req: VercelRequest): AuthUser {
  const user = authenticateRequest(req);
  if (!user.isAdmin) {
    throw new HttpError(403, 'Доступ разрешён только оператору');
  }
  return user;
}

export function sendApiError(res: VercelResponse, err: unknown) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error('Unhandled API error:', err);
  return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
}

export function handleApiError(err: unknown): Response {
  if (err instanceof HttpError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  console.error('Unhandled API error:', err);
  return Response.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 });
}
