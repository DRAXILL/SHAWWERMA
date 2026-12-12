import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../server/db.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const items = await sql`
      SELECT id, title, description, price, image_url, is_available
      FROM menu_items
      WHERE is_available = TRUE
      ORDER BY sort_order ASC, id ASC
    `;
    return res.status(200).json({ items });
  } catch (err) {
    console.error('GET /api/menu error:', err);
    return res.status(500).json({ error: 'Failed to load menu' });
  }
}