import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../server/db.js';
import { requireAdminRequest, sendApiError } from '../server/auth.js';
import {
  DELIVERY_FEE,
  FREE_DELIVERY_FROM,
  loadModifiersCatalog,
  PICKUP_POINTS,
} from '../server/catalog.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const includeAll = req.query?.all === '1';
    if (includeAll) {
      requireAdminRequest(req);
    }

    const [categories, items, modifiers] = await Promise.all([
      sql`
        SELECT id, name, sort_order
        FROM categories
        ORDER BY sort_order ASC, id ASC
      `,
      includeAll
        ? sql`
            SELECT id, category_id, title, description, price, image_url, is_available, is_customizable, sort_order
            FROM menu_items
            ORDER BY sort_order ASC, id ASC
          `
        : sql`
            SELECT id, category_id, title, description, price, image_url, is_available, is_customizable, sort_order
            FROM menu_items
            WHERE is_available = TRUE
            ORDER BY sort_order ASC, id ASC
          `,
      loadModifiersCatalog(includeAll),
    ]);

    return res.status(200).json({
      categories,
      items,
      modifiers,
      pickupPoints: PICKUP_POINTS,
      deliveryConfig: {
        fee: DELIVERY_FEE,
        freeFrom: FREE_DELIVERY_FROM,
      },
    });
  } catch (err) {
    return sendApiError(res, err);
  }
}
