import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../server/db.js';
import { requireAdminRequest, sendApiError } from '../server/auth.js';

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

    const categories = await sql`
      SELECT id, name, sort_order
      FROM categories
      ORDER BY sort_order ASC, id ASC
    `;

    const items = includeAll
      ? await sql`
          SELECT id, category_id, title, description, price, image_url, is_available, sort_order
          FROM menu_items
          ORDER BY sort_order ASC, id ASC
        `
      : await sql`
          SELECT id, category_id, title, description, price, image_url, is_available, sort_order
          FROM menu_items
          WHERE is_available = TRUE
          ORDER BY sort_order ASC, id ASC
        `;

    return res.status(200).json({ categories, items });
  } catch (err) {
    return sendApiError(res, err);
  }
}
