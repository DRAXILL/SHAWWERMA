import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../../server/db.js';
import { HttpError, requireAdminRequest, sendApiError } from '../../server/auth.js';

function isPgUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    requireAdminRequest(req);

    if (req.method === 'GET') {
      const categories = await sql`
        SELECT id, name, sort_order
        FROM categories
        ORDER BY sort_order ASC, id ASC
      `;
      return res.status(200).json({ categories });
    }

    if (req.method === 'POST') {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const sortOrderRaw = req.body?.sort_order ?? req.body?.sortOrder ?? 0;
      const sortOrder = Number(sortOrderRaw);

      if (!name || name.length > 80) {
        throw new HttpError(400, 'Название категории должно быть от 1 до 80 символов');
      }
      if (!Number.isInteger(sortOrder)) {
        throw new HttpError(400, 'Порядок сортировки должен быть целым числом');
      }

      try {
        const rows = await sql`
          INSERT INTO categories (name, sort_order)
          VALUES (${name}, ${sortOrder})
          RETURNING id, name, sort_order
        `;
        return res.status(201).json({ category: rows[0] });
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new HttpError(409, 'Категория с таким названием уже существует');
        }
        throw err;
      }
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    return sendApiError(res, err);
  }
}
