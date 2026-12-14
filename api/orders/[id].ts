import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../../server/db.js';
import { authenticateRequest, getRequestUrl, HttpError, sendApiError } from '../../server/auth.js';
import { sendOrderStatusNotification } from '../../server/telegram.js';

const ALLOWED_STATUSES = new Set([
  'new',
  'accepted',
  'cooking',
  'delivering',
  'ready',
  'done',
  'completed',
  'cancelled',
]);
const CLOSED_STATUSES = new Set(['done', 'completed', 'cancelled']);

function parseOrderId(req: VercelRequest): number {
  const queryId = Array.isArray(req.query?.id) ? req.query.id[0] : req.query?.id;
  const pathLast = new URL(getRequestUrl(req)).pathname.split('/').pop();
  const id = Number(queryId ?? pathLast);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Неверный номер заказа');
  }
  return id;
}

async function handleGetOrder(req: VercelRequest, res: VercelResponse) {
  const user = authenticateRequest(req);
  const orderId = parseOrderId(req);

  const rows = await sql`
    SELECT
      o.*,
      u.telegram_id AS customer_tg_id,
      u.first_name AS customer_first_name,
      u.last_name AS customer_last_name,
      u.username AS customer_username
    FROM orders o
    JOIN users u ON u.id = o.user_id
    WHERE o.id = ${orderId}
    LIMIT 1
  `;

  const row = rows[0];
  if (!row) {
    throw new HttpError(404, 'Заказ не найден');
  }

  const ownerTgId = Number(row.customer_tg_id);
  if (!user.isAdmin && ownerTgId !== user.id) {
    throw new HttpError(404, 'Заказ не найден');
  }

  const items = await sql`
    SELECT
      oi.menu_item_id,
      oi.quantity,
      oi.unit_price,
      COALESCE(oi.item_title, mi.title) AS title,
      oi.size_name,
      oi.addons,
      oi.sauces,
      oi.exclusions,
      oi.config_summary
    FROM order_items oi
    LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
    WHERE oi.order_id = ${orderId}
    ORDER BY oi.id ASC
  `;

  return res.status(200).json({ order: row, items });
}

async function handlePatchOrder(req: VercelRequest, res: VercelResponse) {
  const user = authenticateRequest(req);
  const orderId = parseOrderId(req);

  const nextStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
  if (!ALLOWED_STATUSES.has(nextStatus)) {
    throw new HttpError(400, 'Недопустимый статус заказа');
  }

  const existingRows = await sql`
    SELECT o.*, u.telegram_id AS customer_tg_id
    FROM orders o
    JOIN users u ON u.id = o.user_id
    WHERE o.id = ${orderId}
    LIMIT 1
  `;
  const existing = existingRows[0];
  if (!existing) {
    throw new HttpError(404, 'Заказ не найден');
  }

  const isOwner = Number(existing.customer_tg_id) === user.id;
  if (!user.isAdmin && !isOwner) {
    throw new HttpError(404, 'Заказ не найден');
  }

  const currentStatus = String(existing.status);
  if (CLOSED_STATUSES.has(currentStatus)) {
    throw new HttpError(409, 'Закрытый заказ нельзя изменить');
  }

  if (!user.isAdmin) {
    if (currentStatus !== 'new' || nextStatus !== 'cancelled') {
      throw new HttpError(403, 'Клиент может только отменить новый заказ');
    }
  } else if (nextStatus === 'new' && currentStatus !== 'new') {
    throw new HttpError(400, 'Нельзя вернуть заказ обратно в статус «Новый»');
  }

  const notifyError = await sendOrderStatusNotification(
    String(existing.customer_tg_id),
    orderId,
    nextStatus
  );

  const updatedRows = await sql`
    UPDATE orders
    SET
      status = ${nextStatus},
      notify_error = ${notifyError},
      updated_at = NOW()
    WHERE id = ${orderId}
    RETURNING *
  `;

  return res.status(200).json({ order: updatedRows[0] });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === 'GET') {
      return await handleGetOrder(req, res);
    }
    if (req.method === 'PATCH') {
      return await handlePatchOrder(req, res);
    }
    res.setHeader('Allow', 'GET, PATCH');
    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    return sendApiError(res, err);
  }
}
