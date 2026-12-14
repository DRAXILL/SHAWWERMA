import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authenticateRequest, HttpError, sendApiError } from '../server/auth.js';
import { sql } from '../server/db.js';
import { ensureUserProfile } from '../server/users.js';

async function loadUserFavorites(userId: number) {
  const rows = await sql`
    SELECT
      mi.id,
      mi.category_id,
      mi.title,
      mi.description,
      mi.price,
      mi.image_url,
      mi.is_available,
      mi.is_customizable,
      mi.sort_order,
      f.created_at AS favorited_at
    FROM favorites f
    JOIN menu_items mi ON mi.id = f.menu_item_id
    WHERE f.user_id = ${userId} AND mi.is_available = TRUE
    ORDER BY f.created_at DESC, mi.sort_order ASC
  `;
  return rows;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const authUser = authenticateRequest(req);
    const profile = await ensureUserProfile(authUser);

    if (req.method === 'GET') {
      const items = await loadUserFavorites(profile.id);
      const favoriteIds = items.map((item) => Number(item.id));
      return res.status(200).json({ favoriteIds, items });
    }

    if (req.method === 'POST') {
      const menuItemId = Number(req.body?.menuItemId ?? req.body?.menu_item_id);
      if (!Number.isInteger(menuItemId) || menuItemId <= 0) {
        throw new HttpError(400, 'Некорректный ID блюда');
      }

      const menuRows = await sql`
        SELECT id FROM menu_items WHERE id = ${menuItemId} LIMIT 1
      `;
      if (menuRows.length === 0) {
        throw new HttpError(404, 'Блюдо не найдено');
      }

      const mode = req.body?.action === 'add' ? 'add' : req.body?.action === 'remove' ? 'remove' : 'toggle';

      const existing = await sql`
        SELECT id FROM favorites
        WHERE user_id = ${profile.id} AND menu_item_id = ${menuItemId}
        LIMIT 1
      `;

      let isFavorite = existing.length > 0;
      if (mode === 'remove' || (mode === 'toggle' && isFavorite)) {
        await sql`
          DELETE FROM favorites
          WHERE user_id = ${profile.id} AND menu_item_id = ${menuItemId}
        `;
        isFavorite = false;
      } else if (mode === 'add' || (mode === 'toggle' && !isFavorite)) {
        await sql`
          INSERT INTO favorites (user_id, menu_item_id)
          VALUES (${profile.id}, ${menuItemId})
          ON CONFLICT (user_id, menu_item_id) DO NOTHING
        `;
        isFavorite = true;
      }

      const items = await loadUserFavorites(profile.id);
      const favoriteIds = items.map((item) => Number(item.id));
      return res.status(200).json({ isFavorite, favoriteIds, items });
    }

    if (req.method === 'DELETE') {
      const menuItemId = Number(
        req.query?.menuItemId ?? req.body?.menuItemId ?? req.body?.menu_item_id
      );
      if (!Number.isInteger(menuItemId) || menuItemId <= 0) {
        throw new HttpError(400, 'Некорректный ID блюда');
      }

      await sql`
        DELETE FROM favorites
        WHERE user_id = ${profile.id} AND menu_item_id = ${menuItemId}
      `;

      const items = await loadUserFavorites(profile.id);
      const favoriteIds = items.map((item) => Number(item.id));
      return res.status(200).json({ isFavorite: false, favoriteIds, items });
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    return sendApiError(res, err);
  }
}
