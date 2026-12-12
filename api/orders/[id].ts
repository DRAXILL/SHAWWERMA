import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../../server/db.js';
import { verifyTelegramInitData } from '../../server/auth.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const initData = (req.headers['x-telegram-init-data'] as string | undefined) || '';

  let tgUser: { id: number };
  try {
    tgUser = verifyTelegramInitData(initData);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unauthorized';
    return res.status(401).json({ error: message });
  }

  const orderId = Number(req.query.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ error: 'Invalid order id' });
  }

  try {
    const rows = await sql`
      SELECT o.id, o.status, o.total_price, o.comment, o.created_at
      FROM orders o
      JOIN users u ON u.id = o.user_id
      WHERE o.id = ${orderId} AND u.telegram_id = ${tgUser.id}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const items = await sql`
      SELECT oi.menu_item_id, m.title, oi.quantity, oi.unit_price
      FROM order_items oi
      JOIN menu_items m ON m.id = oi.menu_item_id
      WHERE oi.order_id = ${orderId}
      ORDER BY oi.id ASC
    `;

    return res.status(200).json({ order: rows[0], items });
  } catch (err) {
    console.error('GET /api/orders/[id] error:', err);
    return res.status(500).json({ error: 'Failed to load order' });
  }
}