import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../../server/db.js';
import { authenticateRequest, sendApiError } from '../../server/auth.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const user = authenticateRequest(req);

    const userRows = await sql`
      SELECT id
      FROM users
      WHERE telegram_id = ${user.id}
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
        o.subtotal_price,
        o.delivery_price,
        o.fulfillment_type,
        o.pickup_point,
        o.delivery_street,
        o.delivery_house,
        o.comment,
        o.created_at,
        o.updated_at,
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
      LIMIT 50
    `;

    return res.status(200).json({ orders });
  } catch (err) {
    return sendApiError(res, err);
  }
}
