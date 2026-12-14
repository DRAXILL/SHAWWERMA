import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authenticateRequest, HttpError, sendApiError } from '../server/auth.js';
import {
  calculateOrderTotals,
  PICKUP_POINTS,
  resolveConfiguredItems,
  type RawConfigItem,
} from '../server/catalog.js';
import { sql } from '../server/db.js';
import { sendNewOrderAdminNotifications } from '../server/telegram.js';
import { ensureUserProfile, normalizePhone, saveUserProfilePatch } from '../server/users.js';

function isPgUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}

function cleanText(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : null;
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
            o.subtotal_price,
            o.delivery_price,
            o.discount_price,
            o.fulfillment_type,
            o.pickup_point,
            o.delivery_street,
            o.delivery_house,
            o.delivery_apartment,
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
            o.subtotal_price,
            o.delivery_price,
            o.discount_price,
            o.fulfillment_type,
            o.pickup_point,
            o.delivery_street,
            o.delivery_house,
            o.delivery_apartment,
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

  const [orders, summaryRows] = await Promise.all([
    statusFilter
      ? sql`
          SELECT
            o.id,
            o.status,
            o.total_price,
            o.subtotal_price,
            o.delivery_price,
            o.discount_price,
            o.fulfillment_type,
            o.pickup_point,
            o.delivery_street,
            o.delivery_house,
            o.delivery_apartment,
            o.delivery_comment,
            o.customer_full_name,
            o.customer_phone,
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
                    'title', COALESCE(oi.item_title, mi.title),
                    'quantity', oi.quantity,
                    'unit_price', oi.unit_price,
                    'size_name', oi.size_name,
                    'addons', oi.addons,
                    'sauces', oi.sauces,
                    'exclusions', oi.exclusions,
                    'config_summary', oi.config_summary
                  )
                  ORDER BY oi.id ASC
                )
                FROM order_items oi
                LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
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
      : sql`
          SELECT
            o.id,
            o.status,
            o.total_price,
            o.subtotal_price,
            o.delivery_price,
            o.discount_price,
            o.fulfillment_type,
            o.pickup_point,
            o.delivery_street,
            o.delivery_house,
            o.delivery_apartment,
            o.delivery_comment,
            o.customer_full_name,
            o.customer_phone,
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
                    'title', COALESCE(oi.item_title, mi.title),
                    'quantity', oi.quantity,
                    'unit_price', oi.unit_price,
                    'size_name', oi.size_name,
                    'addons', oi.addons,
                    'sauces', oi.sauces,
                    'exclusions', oi.exclusions,
                    'config_summary', oi.config_summary
                  )
                  ORDER BY oi.id ASC
                )
                FROM order_items oi
                LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
                WHERE oi.order_id = o.id
              ),
              '[]'::json
            ) AS items
          FROM orders o
          JOIN users u ON u.id = o.user_id
          ORDER BY o.created_at DESC, o.id DESC
          LIMIT 100
        `,
    sql`
      SELECT
        COUNT(*) FILTER (WHERE status = 'new')::int AS new_count,
        COUNT(*) FILTER (WHERE status IN ('accepted', 'cooking', 'ready', 'delivering'))::int AS in_progress_count,
        COUNT(*) FILTER (WHERE status IN ('done', 'completed'))::int AS completed_count,
        COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_count,
        COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE AND status <> 'cancelled')::int AS today_orders_count,
        COALESCE(
          SUM(total_price) FILTER (WHERE created_at >= CURRENT_DATE AND status <> 'cancelled'),
          0
        )::numeric(12, 2) AS today_revenue
      FROM orders
    `,
  ]);

  const s = summaryRows[0] ?? {};
  const summary = {
    newCount: Number(s.new_count ?? 0),
    inProgressCount: Number(s.in_progress_count ?? 0),
    completedCount: Number(s.completed_count ?? 0),
    cancelledCount: Number(s.cancelled_count ?? 0),
    todayOrdersCount: Number(s.today_orders_count ?? 0),
    todayRevenue: Number(s.today_revenue ?? 0),
  };

  return res.status(200).json({ orders, summary });
}

async function handleCreateOrder(req: VercelRequest, res: VercelResponse) {
  const authUser = authenticateRequest(req);
  const profile = await ensureUserProfile(authUser);

  const clientRequestId = cleanText(req.body?.clientRequestId ?? req.body?.client_request_id, 100);
  if (clientRequestId) {
    const existingRows = await sql`
      SELECT *
      FROM orders
      WHERE user_id = ${profile.id} AND client_request_id = ${clientRequestId}
      LIMIT 1
    `;
    const existingOrder = existingRows[0];
    if (existingOrder) {
      const existingItems = await sql`
        SELECT
          oi.menu_item_id,
          COALESCE(oi.item_title, mi.title) AS title,
          oi.quantity,
          oi.unit_price,
          oi.size_name,
          oi.addons,
          oi.sauces,
          oi.exclusions,
          oi.config_summary
        FROM order_items oi
        LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
        WHERE oi.order_id = ${existingOrder.id}
        ORDER BY oi.id ASC
      `;
      return res.status(200).json({ order: existingOrder, items: existingItems, duplicate: true });
    }
  }

  let rawItems: RawConfigItem[] = Array.isArray(req.body?.items) ? req.body.items : [];
  if (rawItems.length === 0 && req.body?.useCart !== false) {
    const cartRows = await sql`
      SELECT menu_item_id, size_id, addon_ids, sauce_ids, exclusion_ids, quantity
      FROM cart_items
      WHERE user_id = ${profile.id}
      ORDER BY created_at ASC, id ASC
    `;
    rawItems = cartRows.map((row) => ({
      menuItemId: row.menu_item_id,
      sizeId: row.size_id,
      addonIds: row.addon_ids,
      sauceIds: row.sauce_ids,
      exclusionIds: row.exclusion_ids,
      quantity: row.quantity,
    }));
  }

  if (rawItems.length === 0) {
    throw new HttpError(400, 'Корзина пуста');
  }

  const fulfillmentRaw = req.body?.fulfillmentType ?? req.body?.fulfillment_type ?? 'delivery';
  const fulfillmentType: 'delivery' | 'pickup' =
    fulfillmentRaw === 'pickup' ? 'pickup' : 'delivery';

  const fullName =
    cleanText(req.body?.fullName ?? req.body?.full_name, 120) ?? profile.full_name;
  if (!fullName || fullName.length < 2) {
    throw new HttpError(400, 'Укажите ваше ФИО или имя');
  }

  const rawPhone = req.body?.phone !== undefined ? req.body.phone : profile.phone;
  const phone = normalizePhone(rawPhone);
  if (!phone) {
    throw new HttpError(400, 'Укажите номер телефона');
  }

  let deliveryStreet: string | null = null;
  let deliveryHouse: string | null = null;
  let deliveryApartment: string | null = null;
  let deliveryComment: string | null = null;
  let pickupPoint: string | null = null;

  if (fulfillmentType === 'delivery') {
    deliveryStreet =
      cleanText(req.body?.deliveryStreet ?? req.body?.delivery_street, 160) ??
      profile.delivery_street;
    deliveryHouse =
      cleanText(req.body?.deliveryHouse ?? req.body?.delivery_house, 40) ??
      profile.delivery_house;
    deliveryApartment =
      cleanText(req.body?.deliveryApartment ?? req.body?.delivery_apartment, 40) ?? null;
    deliveryComment =
      cleanText(req.body?.deliveryComment ?? req.body?.delivery_comment, 300) ?? null;

    if (!deliveryStreet || !deliveryHouse) {
      throw new HttpError(400, 'Укажите улицу и дом для доставки');
    }
  } else {
    const requestedPickup =
      cleanText(req.body?.pickupPoint ?? req.body?.pickup_point, 160) ??
      profile.last_pickup_point ??
      `${PICKUP_POINTS[0].name} (${PICKUP_POINTS[0].address})`;
    const matchedPoint = PICKUP_POINTS.find(
      (p) =>
        p.id === requestedPickup ||
        p.name === requestedPickup ||
        `${p.name} (${p.address})` === requestedPickup
    );
    pickupPoint = matchedPoint
      ? `${matchedPoint.name} (${matchedPoint.address})`
      : `${PICKUP_POINTS[0].name} (${PICKUP_POINTS[0].address})`;
  }

  const comment = cleanText(req.body?.comment, 500);
  const resolvedItems = await resolveConfiguredItems(rawItems);
  const subtotalPrice = resolvedItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const totals = calculateOrderTotals(subtotalPrice, fulfillmentType);

  await saveUserProfilePatch(profile.id, profile, {
    fullName,
    phone,
    deliveryStreet: fulfillmentType === 'delivery' ? deliveryStreet : undefined,
    deliveryHouse: fulfillmentType === 'delivery' ? deliveryHouse : undefined,
    deliveryApartment: fulfillmentType === 'delivery' ? deliveryApartment : undefined,
    deliveryComment: fulfillmentType === 'delivery' ? deliveryComment : undefined,
    lastFulfillmentType: fulfillmentType,
    lastPickupPoint: fulfillmentType === 'pickup' ? pickupPoint : undefined,
  });

  let createdOrder: Record<string, unknown> | undefined;
  try {
    const orderRows = await sql`
      INSERT INTO orders (
        user_id,
        status,
        total_price,
        subtotal_price,
        delivery_price,
        discount_price,
        comment,
        client_request_id,
        customer_full_name,
        customer_phone,
        fulfillment_type,
        delivery_street,
        delivery_house,
        delivery_apartment,
        delivery_comment,
        pickup_point
      )
      VALUES (
        ${profile.id},
        'new',
        ${totals.totalPrice.toFixed(2)},
        ${totals.subtotalPrice.toFixed(2)},
        ${totals.deliveryPrice.toFixed(2)},
        ${totals.discountPrice.toFixed(2)},
        ${comment},
        ${clientRequestId},
        ${fullName},
        ${phone},
        ${fulfillmentType},
        ${deliveryStreet},
        ${deliveryHouse},
        ${deliveryApartment},
        ${deliveryComment},
        ${pickupPoint}
      )
      RETURNING *
    `;
    createdOrder = orderRows[0];
  } catch (err) {
    if (clientRequestId && isPgUniqueViolation(err)) {
      const existingRows = await sql`
        SELECT *
        FROM orders
        WHERE user_id = ${profile.id} AND client_request_id = ${clientRequestId}
        LIMIT 1
      `;
      if (existingRows[0]) {
        return res.status(200).json({ order: existingRows[0], duplicate: true });
      }
    }
    throw err;
  }

  if (!createdOrder?.id) {
    throw new HttpError(500, 'Не удалось создать заказ');
  }

  const insertedItems = [];
  for (const item of resolvedItems) {
    const rows = await sql`
      INSERT INTO order_items (
        order_id,
        menu_item_id,
        quantity,
        unit_price,
        item_title,
        size_id,
        size_name,
        size_price_delta,
        addons,
        sauces,
        exclusions,
        config_summary
      )
      VALUES (
        ${createdOrder.id},
        ${item.menuItemId},
        ${item.quantity},
        ${item.unitPrice.toFixed(2)},
        ${item.title},
        ${item.sizeId},
        ${item.sizeName},
        ${item.sizePriceDelta.toFixed(2)},
        ${JSON.stringify(item.addons)}::jsonb,
        ${JSON.stringify(item.sauces)}::jsonb,
        ${JSON.stringify(item.exclusions)}::jsonb,
        ${item.configSummary}
      )
      RETURNING
        menu_item_id,
        item_title AS title,
        quantity,
        unit_price,
        size_name,
        addons,
        sauces,
        exclusions,
        config_summary
    `;
    if (rows[0]) insertedItems.push(rows[0]);
  }

  await sql`DELETE FROM cart_items WHERE user_id = ${profile.id}`;

  const addressOrPickup =
    fulfillmentType === 'delivery'
      ? [
          `${deliveryStreet}, д. ${deliveryHouse}`,
          deliveryApartment ? `кв./подъезд ${deliveryApartment}` : null,
        ]
          .filter(Boolean)
          .join(', ')
      : pickupPoint ?? 'Самовывоз';

  const itemsSummary = resolvedItems.map((item) => {
    const cfg = item.configSummary ? ` (${item.configSummary})` : '';
    return `• ${item.title}${cfg} × ${item.quantity} — ${item.lineTotal.toFixed(0)} руб.`;
  });

  await sendNewOrderAdminNotifications({
    orderId: Number(createdOrder.id),
    customerName: fullName,
    customerPhone: phone,
    fulfillmentType,
    addressOrPickup,
    totalPrice: totals.totalPrice,
    itemsSummary,
  });

  return res.status(201).json({ order: createdOrder, items: insertedItems });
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
