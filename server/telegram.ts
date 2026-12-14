const STATUS_TEXT: Record<string, string> = {
  new: 'принят',
  accepted: 'принят',
  cooking: 'готовится',
  delivering: 'в пути',
  ready: 'готов к выдаче',
  done: 'доставлен',
  completed: 'выдан',
  cancelled: 'отменён',
};

export async function sendOrderStatusNotification(
  tgUserId: number | string,
  orderId: number | string,
  status: string
): Promise<string | null> {
  const botToken = process.env.BOT_TOKEN;
  if (!botToken) {
    return 'BOT_TOKEN не задан';
  }

  const statusLabel = STATUS_TEXT[status] ?? status;
  const text = `Заказ №${orderId}: ${statusLabel}`;

  try {
    const resp = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: tgUserId,
        text,
      }),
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
