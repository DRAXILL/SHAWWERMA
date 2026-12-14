import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authenticateRequest, HttpError, sendApiError } from '../server/auth.js';
import {
  DELIVERY_FEE,
  FREE_DELIVERY_FROM,
  resolveConfiguredItems,
  type RawConfigItem,
} from '../server/catalog.js';
import { sql } from '../server/db.js';
import { ensureUserProfile } from '../server/users.js';

async function loadHydratedCart(userId: number) {
  const rows = await sql`
    SELECT
      ci.id,
      ci.menu_item_id,
      ci.size_id,
      ci.addon_ids,
      ci.sauce_ids,
      ci.exclusion_ids,
      ci.quantity
    FROM cart_items ci
    ORDER BY ci.created_at ASC, ci.id ASC
  `;
  // Filter to userId explicitly via parameterized query below
  void rows;

  const userRows = await sql`
    SELECT
      id,
      menu_item_id,
      size_id,
      addon_ids,
      sauce_ids,
      exclusion_ids,
      quantity
    FROM cart_items
    WHERE user_id = ${userId}
    ORDER BY created_at ASC, id ASC
  `;

  if (userRows.length === 0) {
    return {
      items: [],
      subtotalPrice: 0,
      totalCount: 0,
      deliveryFee: DELIVERY_FEE,
      freeDeliveryFrom: FREE_DELIVERY_FROM,
    };
  }

  const hydratedItems = [];
  for (const row of userRows) {
    try {
      const [resolved] = await resolveConfiguredItems([
        {
          menuItemId: Number(row.menu_item_id),
          sizeId: row.size_id !== null ? Number(row.size_id) : null,
          addonIds: Array.isArray(row.addon_ids) ? row.addon_ids : [],
          sauceIds: Array.isArray(row.sauce_ids) ? row.sauce_ids : [],
          exclusionIds: Array.isArray(row.exclusion_ids) ? row.exclusion_ids : [],
          quantity: Number(row.quantity),
        },
      ]);
      if (resolved) {
        hydratedItems.push({
          id: Number(row.id),
          ...resolved,
        });
      }
    } catch {
      // Remove stale/unavailable cart items automatically
      await sql`DELETE FROM cart_items WHERE id = ${Number(row.id)} AND user_id = ${userId}`;
    }
  }

  const subtotalPrice = hydratedItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const totalCount = hydratedItems.reduce((sum, item) => sum + item.quantity, 0);

  return {
    items: hydratedItems,
    subtotalPrice,
    totalCount,
    deliveryFee: DELIVERY_FEE,
    freeDeliveryFrom: FREE_DELIVERY_FROM,
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const authUser = authenticateRequest(req);
    const profile = await ensureUserProfile(authUser);

    if (req.method === 'GET') {
      const cart = await loadHydratedCart(profile.id);
      return res.status(200).json(cart);
    }

    if (req.method === 'POST') {
      const rawItems: RawConfigItem[] = Array.isArray(req.body?.items)
        ? req.body.items
        : [req.body as RawConfigItem];

      if (rawItems.length === 0) {
        throw new HttpError(400, 'Не переданы позиции для добавления');
      }

      const resolved = await resolveConfiguredItems(rawItems);
      if (req.body?.replaceAll === true) {
        await sql`DELETE FROM cart_items WHERE user_id = ${profile.id}`;
      }

      for (const item of resolved) {
        await sql`
          INSERT INTO cart_items (
            user_id,
            menu_item_id,
            size_id,
            addon_ids,
            sauce_ids,
            exclusion_ids,
            config_hash,
            quantity
          )
          VALUES (
            ${profile.id},
            ${item.menuItemId},
            ${item.sizeId},
            ${JSON.stringify(item.addonIds)}::jsonb,
            ${JSON.stringify(item.sauceIds)}::jsonb,
            ${JSON.stringify(item.exclusionIds)}::jsonb,
            ${item.configHash},
            ${item.quantity}
          )
          ON CONFLICT (user_id, config_hash) DO UPDATE SET
            quantity = LEAST(50, cart_items.quantity + EXCLUDED.quantity),
            updated_at = NOW()
        `;
      }

      const cart = await loadHydratedCart(profile.id);
      return res.status(200).json(cart);
    }

    if (req.method === 'PATCH') {
      const cartItemId = Number(req.body?.id ?? req.query?.id);
      if (!Number.isInteger(cartItemId) || cartItemId <= 0) {
        throw new HttpError(400, 'Некорректный ID позиции корзины');
      }

      const existingRows = await sql`
        SELECT id, menu_item_id, size_id, addon_ids, sauce_ids, exclusion_ids, quantity
        FROM cart_items
        WHERE id = ${cartItemId} AND user_id = ${profile.id}
        LIMIT 1
      `;
      const existing = existingRows[0];
      if (!existing) {
        throw new HttpError(404, 'Позиция в корзине не найдена');
      }

      const nextQty =
        req.body?.quantity !== undefined
          ? Number(req.body.quantity)
          : req.body?.delta !== undefined
            ? Number(existing.quantity) + Number(req.body.delta)
            : Number(existing.quantity);

      if (!Number.isInteger(nextQty)) {
        throw new HttpError(400, 'Некорректное количество');
      }

      if (nextQty <= 0) {
        await sql`DELETE FROM cart_items WHERE id = ${cartItemId} AND user_id = ${profile.id}`;
        const cart = await loadHydratedCart(profile.id);
        return res.status(200).json(cart);
      }

      if (nextQty > 50) {
        throw new HttpError(400, 'Максимум 50 единиц одной позиции');
      }

      const hasConfigUpdate =
        req.body?.sizeId !== undefined ||
        req.body?.addonIds !== undefined ||
        req.body?.sauceIds !== undefined ||
        req.body?.exclusionIds !== undefined ||
        req.body?.menuItemId !== undefined;

      if (!hasConfigUpdate) {
        await sql`
          UPDATE cart_items
          SET quantity = ${nextQty}, updated_at = NOW()
          WHERE id = ${cartItemId} AND user_id = ${profile.id}
        `;
        const cart = await loadHydratedCart(profile.id);
        return res.status(200).json(cart);
      }

      const [resolved] = await resolveConfiguredItems([
        {
          menuItemId: req.body?.menuItemId ?? existing.menu_item_id,
          sizeId: req.body?.sizeId !== undefined ? req.body.sizeId : existing.size_id,
          addonIds: req.body?.addonIds !== undefined ? req.body.addonIds : existing.addon_ids,
          sauceIds: req.body?.sauceIds !== undefined ? req.body.sauceIds : existing.sauce_ids,
          exclusionIds:
            req.body?.exclusionIds !== undefined ? req.body.exclusionIds : existing.exclusion_ids,
          quantity: nextQty,
        },
      ]);

      const conflicting = await sql`
        SELECT id, quantity
        FROM cart_items
        WHERE user_id = ${profile.id} AND config_hash = ${resolved.configHash} AND id <> ${cartItemId}
        LIMIT 1
      `;

      if (conflicting.length > 0) {
        const mergedQty = Math.min(50, Number(conflicting[0].quantity) + resolved.quantity);
        await sql`
          UPDATE cart_items
          SET quantity = ${mergedQty}, updated_at = NOW()
          WHERE id = ${Number(conflicting[0].id)} AND user_id = ${profile.id}
        `;
        await sql`DELETE FROM cart_items WHERE id = ${cartItemId} AND user_id = ${profile.id}`;
      } else {
        await sql`
          UPDATE cart_items
          SET
            menu_item_id = ${resolved.menuItemId},
            size_id = ${resolved.sizeId},
            addon_ids = ${JSON.stringify(resolved.addonIds)}::jsonb,
            sauce_ids = ${JSON.stringify(resolved.sauceIds)}::jsonb,
            exclusion_ids = ${JSON.stringify(resolved.exclusionIds)}::jsonb,
            config_hash = ${resolved.configHash},
            quantity = ${resolved.quantity},
            updated_at = NOW()
          WHERE id = ${cartItemId} AND user_id = ${profile.id}
        `;
      }

      const cart = await loadHydratedCart(profile.id);
      return res.status(200).json(cart);
    }

    if (req.method === 'DELETE') {
      const rawId = req.query?.id ?? req.body?.id;
      if (rawId !== undefined && rawId !== '') {
        const cartItemId = Number(rawId);
        if (!Number.isInteger(cartItemId) || cartItemId <= 0) {
          throw new HttpError(400, 'Некорректный ID позиции корзины');
        }
        await sql`DELETE FROM cart_items WHERE id = ${cartItemId} AND user_id = ${profile.id}`;
      } else {
        await sql`DELETE FROM cart_items WHERE user_id = ${profile.id}`;
      }

      const cart = await loadHydratedCart(profile.id);
      return res.status(200).json(cart);
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    return sendApiError(res, err);
  }
}
