import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../server/db.js';
import { authenticateRequest, HttpError, sendApiError } from '../server/auth.js';

interface RawOrderItem {
  menuItemId?: unknown;
  menu_item_id?: unknown;
  itemId?: unknown;
  quantity?: unknown;
}

async function handleGetOrders(req: VercelRequest, res: VercelResponse) {
  const user = authenticateRequest(req);
  const mineOnly = req.query?.mine === '1';
  const statusFilter =
    typeof req.query?.status === 'string' && req.query.status.trim().length > 0
      ? req.query.status.trim()
      : null;

  if (!user.isAdmin || mineOnly) {
    const orders = statusFilter
      ? await sql`
          SELECT
            o.id,
            o.status,
            o.total_price,
            o.comment,
            o.created_at,
            o.updated_at,
            COALESCE(
              (SELECT SUM(oi.quantity)::int FROM order_items oi WHERE oi.order_id = o.id),
              0
            ) AS items_count
          FROM orders o
          JOIN users u ON u.id = o.user_id
          WHERE u.telegram_id = ${user.id} AND o.status = ${statusFilter}
          ORDER BY o.created_at DESC, o.id DESC
          LIMIT 50
        `
      : await sql`
          SELECT
            o.id,
            o.status,
            o.total_price,
            o.comment,
            o.created_at,
            o.updated_at,
            COALESCE(
              (SELECT SUM(oi.quantity)::int FROM order_items oi WHERE oi.order_id = o.id),
              0
            ) AS items_count
          FROM orders o
          JOIN users u ON u.id = o.user_id
          WHERE u.telegram_id = ${user.id}
          ORDER BY o.created_at DESC, o.id DESC
          LIMIT 50
        `;

    return res.status(200).json({ orders });
  }

  const orders = statusFilter
    ? await sql`
        SELECT
          o.id,
          o.status,
          o.total_price,
          o.comment,
          o.notify_error,
          o.created_at,
          o.updated_at,
          u.telegram_id AS customer_tg_id,
          u.first_name AS customer_first_name,
          u.last_name AS customer_last_name,
          u.username AS customer_username,
          COALESCE(
            (
              SELECT json_agg(
                json_build_object(
                  'menu_item_id', oi.menu_item_id,
                  'title', mi.title,
                  'quantity', oi.quantity,
                  'unit_price', oi.unit_price
                )
                ORDER BY oi.id ASC
              )
              FROM order_items oi
              JOIN menu_items mi ON mi.id = oi.menu_item_id
              WHERE oi.order_id = o.id
            ),
            '[]'::json
          ) AS items
        FROM orders o
        JOIN users u ON u.id = o.user_id
        WHERE o.status = ${statusFilter}
        ORDER BY o.created_at DESC, o.id DESC
        LIMIT 100
      `
    : await sql`
        SELECT
          o.id,
          o.status,
          o.total_price,
          o.comment,
          o.notify_error,
          o.created_at,
          o.updated_at,
          u.telegram_id AS customer_tg_id,
          u.first_name AS customer_first_name,
          u.last_name AS customer_last_name,
          u.username AS customer_username,
          COALESCE(
            (
              SELECT json_agg(
                json_build_object(
                  'menu_item_id', oi.menu_item_id,
                  'title', mi.title,
                  'quantity', oi.quantity,
                  'unit_price', oi.unit_price
                )
                ORDER BY oi.id ASC
              )
              FROM order_items oi
              JOIN menu_items mi ON mi.id = oi.menu_item_id
              WHERE oi.order_id = o.id
            ),
            '[]'::json
          ) AS items
        FROM orders o
        JOIN users u ON u.id = o.user_id
        ORDER BY o.created_at DESC, o.id DESC
        LIMIT 100
      `;

  return res.status(200).json({ orders });
}

async function handleCreateOrder(req: VercelRequest, res: VercelResponse) {
  const user = authenticateRequest(req);

  const rawItems: RawOrderItem[] = Array.isArray(req.body?.items) ? req.body.items : [];
  const comment =
    typeof req.body?.comment === 'string' && req.body.comment.trim().length > 0
      ? req.body.comment.trim().slice(0, 500)
      : null;

  if (rawItems.length === 0) {
    throw new HttpError(400, 'Корзина пуста');
  }

  const qtyByItemId = new Map<number, number>();
  for (const row of rawItems) {
    const candidateId = row?.menuItemId ?? row?.menu_item_id ?? row?.itemId;
    const itemId = Number(candidateId);
    const qty = Number(row?.quantity);

    if (!Number.isInteger(itemId) || itemId <= 0) {
      throw new HttpError(400, 'Некорректный ID блюда');
    }
    if (!Number.isInteger(qty) || qty <= 0 || qty > 50) {
      throw new HttpError(400, 'Некорректное количество (допустимо от 1 до 50)');
    }

    qtyByItemId.set(itemId, (qtyByItemId.get(itemId) ?? 0) + qty);
  }

  const userRows = await sql`
    INSERT INTO users (telegram_id, username, first_name, last_name)
    VALUES (
      ${user.id},
      ${user.username ?? null},
      ${user.firstName || 'User'},
      ${user.lastName ?? null}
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
    throw new HttpError(500, 'Не удалось сохранить пользователя');
  }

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
      throw new HttpError(400, `Блюдо #${menuItemId} не найдено`);
    }
    if (!found.is_available) {
      throw new HttpError(400, `Блюдо «${found.title}» сейчас недоступно`);
    }
    totalPrice += found.price * quantity;
    normalizedItems.push({
      menuItemId,
      quantity,
      unitPrice: found.price,
    });
  }

  const orderRows = await sql`
    INSERT INTO orders (user_id, status, total_price, comment)
    VALUES (${userId}, 'new', ${totalPrice.toFixed(2)}, ${comment})
    RETURNING id, status, total_price, comment, created_at, updated_at
  `;

  const createdOrder = orderRows[0];
  if (!createdOrder?.id) {
    throw new HttpError(500, 'Не удалось создать заказ');
  }

  for (const item of normalizedItems) {
    await sql`
      INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price)
      VALUES (${createdOrder.id}, ${item.menuItemId}, ${item.quantity}, ${item.unitPrice.toFixed(2)})
      ON CONFLICT (order_id, menu_item_id) DO UPDATE SET
        quantity = order_items.quantity + EXCLUDED.quantity,
        unit_price = EXCLUDED.unit_price
    `;
  }

  return res.status(201).json({ order: createdOrder });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === 'GET') {
      return await handleGetOrders(req, res);
    }
    if (req.method === 'POST') {
      return await handleCreateOrder(req, res);
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    return sendApiError(res, err);
  }
}
