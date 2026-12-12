import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../server/db.js';
import { verifyTelegramInitData } from '../server/auth.js';

interface CartInputItem {
  menuItemId: number;
  quantity: number;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const initData =
    (req.headers['x-telegram-init-data'] as string | undefined) ||
    (req.body?.initData as string | undefined) ||
    '';

  let tgUser: { id: number; username?: string; first_name?: string; last_name?: string };

  try {
    tgUser = verifyTelegramInitData(initData);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unauthorized';
    return res.status(401).json({ error: message });
  }

  if (req.method === 'GET') {
    try {
      const orders = await sql`
        SELECT o.id, o.status, o.total_price, o.comment, o.created_at
        FROM orders o
        JOIN users u ON u.id = o.user_id
        WHERE u.telegram_id = ${tgUser.id}
        ORDER BY o.created_at DESC, o.id DESC
        LIMIT 20
      `;
      return res.status(200).json({ orders });
    } catch (err) {
      console.error('GET /api/orders error:', err);
      return res.status(500).json({ error: 'Failed to load orders' });
    }
  }

  if (req.method === 'POST') {
    const rawItems = Array.isArray(req.body?.items) ? (req.body.items as CartInputItem[]) : [];
    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim().slice(0, 300) : null;

    const cleanItems = rawItems
      .map((item) => ({
        menuItemId: Number(item.menuItemId),
        quantity: Math.floor(Number(item.quantity)),
      }))
      .filter((item) => Number.isInteger(item.menuItemId) && item.menuItemId > 0 && item.quantity > 0);

    if (cleanItems.length === 0) {
      return res.status(400).json({ error: 'Cart is empty' });
    }

    try {
      const menuIds = cleanItems.map((i) => i.menuItemId);
      const dbMenu = await sql`
        SELECT id, price
        FROM menu_items
        WHERE id = ANY(${menuIds}) AND is_available = TRUE
      `;

      const priceMap = new Map<number, number>();
      for (const row of dbMenu) {
        priceMap.set(Number(row.id), Number(row.price));
      }

      const normalizedItems: { menuItemId: number; quantity: number; unitPrice: number }[] = [];
      let totalPrice = 0;

      for (const item of cleanItems) {
        const unitPrice = priceMap.get(item.menuItemId);
        if (unitPrice === undefined) {
          return res.status(400).json({ error: `Item #${item.menuItemId} is unavailable` });
        }
        normalizedItems.push({
          menuItemId: item.menuItemId,
          quantity: item.quantity,
          unitPrice,
        });
        totalPrice += unitPrice * item.quantity;
      }

      const [userRow] = await sql`
        INSERT INTO users (telegram_id, username, first_name, last_name)
        VALUES (
          ${tgUser.id},
          ${tgUser.username ?? null},
          ${tgUser.first_name ?? 'Guest'},
          ${tgUser.last_name ?? null}
        )
        ON CONFLICT (telegram_id) DO UPDATE SET
          username = EXCLUDED.username,
          first_name = EXCLUDED.first_name,
          last_name = EXCLUDED.last_name
        RETURNING id
      `;

      const [orderRow] = await sql`
        INSERT INTO orders (user_id, status, total_price, comment)
        VALUES (${userRow.id}, 'new', ${totalPrice.toFixed(2)}, ${comment})
        RETURNING id, status, total_price, comment, created_at
      `;

      for (const item of normalizedItems) {
        await sql`
          INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price)
          VALUES (${orderRow.id}, ${item.menuItemId}, ${item.quantity}, ${item.unitPrice.toFixed(2)})
        `;
      }

      return res.status(201).json({ order: orderRow });
    } catch (err) {
      console.error('POST /api/orders error:', err);
      return res.status(500).json({ error: 'Failed to create order' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}