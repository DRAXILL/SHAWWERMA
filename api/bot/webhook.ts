import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getRequestUrl } from '../../server/auth.js';
import { sendTelegramMessage } from '../../server/telegram.js';

interface TelegramUpdate {
  message?: {
    chat?: { id?: number; type?: string };
    from?: { first_name?: string };
    text?: string;
  };
}

function resolveMiniAppUrl(req: VercelRequest): string {
  const configured = process.env.MINI_APP_URL?.trim();
  if (configured && configured.startsWith('https://')) {
    return configured;
  }

  const reqUrl = new URL(getRequestUrl(req));
  return `https://${reqUrl.host}`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (expectedSecret) {
    const provided = req.headers['x-telegram-bot-api-secret-token'];
    if (provided !== expectedSecret) {
      return res.status(401).json({ error: 'Unauthorized webhook' });
    }
  }

  const update = (req.body ?? {}) as TelegramUpdate;
  const message = update.message;
  const chatId = message?.chat?.id;
  const text = (message?.text ?? '').trim();

  if (!chatId || message?.chat?.type !== 'private') {
    return res.status(200).json({ ok: true });
  }

  const miniAppUrl = resolveMiniAppUrl(req);
  const firstName = message?.from?.first_name?.trim();
  const greeting = firstName ? `Привет, ${firstName}!` : 'Привет!';

  if (text.startsWith('/start') || text.startsWith('/menu') || text.startsWith('/help')) {
    await sendTelegramMessage(
      chatId,
      `${greeting} Заказывай свежую шаурму с настройкой размера, соусов и добавок в Mini App SHAWWERMA.`,
      {
        inline_keyboard: [
          [
            {
              text: '🌯 Открыть SHAWWERMA',
              web_app: { url: miniAppUrl },
            },
          ],
        ],
      }
    );
  } else {
    await sendTelegramMessage(
      chatId,
      'Оформить или отследить заказ можно прямо в приложении SHAWWERMA.',
      {
        inline_keyboard: [
          [
            {
              text: '🌯 Открыть меню',
              web_app: { url: miniAppUrl },
            },
          ],
        ],
      }
    );
  }

  return res.status(200).json({ ok: true });
}
