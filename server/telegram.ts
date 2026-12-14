import { getAdminIds } from './auth.js';

const STATUS_TEXT: Record<string, string> = {
  new: 'новый — ожидает подтверждения',
  accepted: 'принят в работу',
  cooking: 'готовится на гриле 🔥',
  ready: 'готов к выдаче ✅',
  delivering: 'передан курьеру 🛵',
  done: 'выполнен (доставлен) 🎉',
  completed: 'выполнен (выдан) 🎉',
  cancelled: 'отменён',
};

export async function sendTelegramMessage(
  chatId: number | string,
  text: string,
  replyMarkup?: Record<string, unknown>
): Promise<string | null> {
  const botToken = process.env.BOT_TOKEN;
  if (!botToken) {
    return 'BOT_TOKEN не задан';
  }

  try {
    const body: Record<string, unknown> = {
      chat_id: chatId,
      text,
    };
    if (replyMarkup) {
      body.reply_markup = replyMarkup;
    }

    const resp = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });

    const data = (await resp.json().catch(() => null)) as
      | { ok?: boolean; description?: string }
      | null;

    if (!resp.ok || !data?.ok) {
      return data?.description || `Telegram HTTP ${resp.status}`;
    }
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : 'Ошибка отправки сообщения в Telegram';
  }
}

export async function sendOrderStatusNotification(
  tgUserId: number | string,
  orderId: number | string,
  status: string
): Promise<string | null> {
  const statusLabel = STATUS_TEXT[status] ?? status;
  const text = `🌯 Заказ №${orderId}: ${statusLabel}`;
  return sendTelegramMessage(tgUserId, text);
}

export async function sendNewOrderAdminNotifications(params: {
  orderId: number | string;
  customerName: string;
  customerPhone: string | null;
  fulfillmentType: 'delivery' | 'pickup';
  addressOrPickup: string;
  totalPrice: number;
  itemsSummary: string[];
}): Promise<void> {
  const adminIds = Array.from(getAdminIds());
  if (adminIds.length === 0) return;

  const fulfillmentLabel =
    params.fulfillmentType === 'delivery' ? 'Доставка' : 'Самовывоз';

  const lines = [
    `🔥 Новый заказ №${params.orderId}`,
    `Клиент: ${params.customerName}`,
    params.customerPhone ? `Телефон: ${params.customerPhone}` : null,
    `Способ: ${fulfillmentLabel} (${params.addressOrPickup})`,
    `Сумма: ${params.totalPrice.toFixed(0)} руб.`,
    '',
    'Состав:',
    ...params.itemsSummary,
  ].filter((line): line is string => line !== null);

  const text = lines.join('\n');

  await Promise.allSettled(adminIds.map((adminId) => sendTelegramMessage(adminId, text)));
}
