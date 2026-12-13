import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../server/db.js';
import { verifyTelegramInitData } from '../server/auth.js';

interface RawOrderItem {
  menuItemId?: unknown;
  menu_item_id?: unknown;
  itemId?: unknown;
  quantity?: unknown;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const rawInitData =
      (req.headers['x-telegram-init-data'] as string | undefined) ||
      (typeof req.body?.initData === 'string' ? req.body.initData : '');

    let tgUser: ReturnType<typeof verifyTelegramInitData>;
    try {
      tgUser = verifyTelegramInitData(rawInitData);
    } catch (authErr) {
      const msg = authErr instanceof Error ? authErr.message : 'Unauthorized';
      const statusCode = msg.includes('BOT_TOKEN') ? 500 : 401;
      return res.status(statusCode).json({ error: msg });
    }

    const rawItems: RawOrderItem[] = Array.isArray(req.body?.items) ? req.body.items : [];
    const comment =
      typeof req.body?.comment === 'string' && req.body.comment.trim().length > 0
        ? req.body.comment.trim().slice(0, 500)
        : null;

    if (rawItems.length === 0) {
      return res.status(400).json({ error: 'Cart is empty' });
    }

    // Нормализуем и объединяем одинаковые позиции меню
    const qtyByItemId = new Map<number, number>();
    for (const row of rawItems) {
      const candidateId = row?.menuItemId ?? row?.menu_item_id ?? row?.itemId;
      const itemId = Number(candidateId);
      const qty = Number(row?.quantity);

      if (!Number.isInteger(itemId) || itemId <= 0) {
        return res.status(400).json({ error: 'Invalid menu item id' });
      }
      if (!Number.isInteger(qty) || qty <= 0 || qty > 50) {
        return res.status(400).json({ error: 'Invalid quantity' });
      }

      qtyByItemId.set(itemId, (qtyByItemId.get(itemId) ?? 0) + qty);
    }

    // 1. Создаём или обновляем пользователя Telegram в users
    const userRows = await sql`
      INSERT INTO users (telegram_id, username, first_name, last_name)
      VALUES (
        ${tgUser.id},
        ${tgUser.username ?? null},
        ${tgUser.first_name || 'User'},
        ${tgUser.last_name ?? null}
      )
      ON CONFLICT (telegram_id) DO UPDATE SET
        username = EXCLUDED.username,
        first_name = EXCLUDED.first_name,
        last_name = EXCLUDED.last_name,
        updated_at = NOW()
      RETURNING id
    `;

    const userId = Number(userRows[0]?.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(500).json({ error: 'Failed to resolve user' });
    }

    // 2. Сверяем позиции и цены из menu_items
    const itemIds = Array.from(qtyByItemId.keys());
    const dbItems = await sql`
      SELECT id, title, price, is_available
      FROM menu_items
      WHERE id = ANY(${itemIds})
    `;

    const dbItemMap = new Map<
      number,
      { id: number; title: string; price: number; is_available: boolean }
    >();
    for (const m of dbItems) {
      dbItemMap.set(Number(m.id), {
        id: Number(m.id),
        title: String(m.title),
        price: Number(m.price),
        is_available: Boolean(m.is_available),
      });
    }

    let totalPrice = 0;
    const normalizedItems: Array<{ menuItemId: number; quantity: number; unitPrice: number }> = [];

    for (const [menuItemId, quantity] of qtyByItemId.entries()) {
      const found = dbItemMap.get(menuItemId);
      if (!found) {
        return res.status(400).json({ error: `Menu item #${menuItemId} not found` });
      }
      if (!found.is_available) {
        return res.status(400).json({ error: `Menu item "${found.title}" is unavailable` });
      }
      totalPrice += found.price * quantity;
      normalizedItems.push({
        menuItemId,
        quantity,
        unitPrice: found.price,
      });
    }

    // 3. Создаём заказ в orders
    const orderRows = await sql`
      INSERT INTO orders (user_id, status, total_price, comment)
      VALUES (${userId}, 'new', ${totalPrice.toFixed(2)}, ${comment})
      RETURNING id, status, total_price, comment, created_at
    `;

    const createdOrder = orderRows[0];
    if (!createdOrder?.id) {
      return res.status(500).json({ error: 'Failed to insert order' });
    }

    // 4. Записываем позиции заказа в order_items
    for (const item of normalizedItems) {
      await sql`
        INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price)
        VALUES (${createdOrder.id}, ${item.menuItemId}, ${item.quantity}, ${item.unitPrice.toFixed(2)})
        ON CONFLICT (order_id, menu_item_id) DO UPDATE SET
          quantity = order_items.quantity + EXCLUDED.quantity,
          unit_price = EXCLUDED.unit_price
      `;
    }

    return res.status(201).json({
      order: createdOrder,
    });
  } catch (err) {
    console.error('POST /api/orders error:', err);
    const message = err instanceof Error ? err.message : 'Failed to create order';
    return res.status(500).json({ error: message });
  }
}