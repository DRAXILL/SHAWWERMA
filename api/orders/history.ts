import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../../server/db.js';
import { verifyTelegramInitData } from '../../server/auth.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const rawInitData =
      (req.headers['x-telegram-init-data'] as string | undefined) ||
      (typeof req.query?.initData === 'string' ? req.query.initData : '');

    let tgUser: ReturnType<typeof verifyTelegramInitData>;
    try {
      tgUser = verifyTelegramInitData(rawInitData);
    } catch (authErr) {
      const msg = authErr instanceof Error ? authErr.message : 'Unauthorized';
      const statusCode = msg.includes('BOT_TOKEN') ? 500 : 401;
      return res.status(statusCode).json({ error: msg });
    }

    const userRows = await sql`
      SELECT id
      FROM users
      WHERE telegram_id = ${tgUser.id}
      LIMIT 1
    `;

    const userId = userRows[0]?.id;
    if (!userId) {
      return res.status(200).json({ orders: [] });
    }

    const orders = await sql`
      SELECT
        o.id,
        o.status,
        o.total_price,
        o.comment,
        o.created_at,
        COALESCE(
          (
            SELECT SUM(oi.quantity)::int
            FROM order_items oi
            WHERE oi.order_id = o.id
          ),
          0
        ) AS items_count
      FROM orders o
      WHERE o.user_id = ${userId}
      ORDER BY o.created_at DESC, o.id DESC
      LIMIT 30
    `;

    return res.status(200).json({ orders });
  } catch (err) {
    console.error('GET /api/orders/history error:', err);
    const message = err instanceof Error ? err.message : 'Failed to load orders history';
    return res.status(500).json({ error: message });
  }
}