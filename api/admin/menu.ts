import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../../server/db.js';
import { HttpError, requireAdminRequest, sendApiError } from '../../server/auth.js';

function isPgCode(err: unknown, code: string): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === code;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    requireAdminRequest(req);

    if (req.method === 'GET') {
      const items = await sql`
        SELECT
          mi.id,
          mi.category_id,
          c.name AS category_name,
          mi.title,
          mi.description,
          mi.price,
          mi.image_url,
          mi.is_available,
          mi.sort_order
        FROM menu_items mi
        LEFT JOIN categories c ON c.id = mi.category_id
        ORDER BY mi.sort_order ASC, mi.id ASC
      `;
      return res.status(200).json({ items });
    }

    if (req.method === 'POST') {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 500) : '';
      const price = Number(req.body?.price);
      const imageUrl =
        typeof req.body?.image_url === 'string' && req.body.image_url.trim().length > 0
          ? req.body.image_url.trim()
          : null;
      const isAvailable =
        req.body?.is_available !== undefined ? Boolean(req.body.is_available) : true;
      const sortOrder =
        req.body?.sort_order !== undefined ? Number(req.body.sort_order) : 0;

      const rawCategoryId = req.body?.category_id ?? req.body?.categoryId;
      const categoryId =
        rawCategoryId === null || rawCategoryId === undefined || rawCategoryId === ''
          ? null
          : Number(rawCategoryId);

      if (!title || title.length > 120) {
        throw new HttpError(400, 'Название блюда должно быть от 1 до 120 символов');
      }
      if (!Number.isFinite(price) || price <= 0 || price > 100000) {
        throw new HttpError(400, 'Цена должна быть положительным числом');
      }
      if (!Number.isInteger(sortOrder)) {
        throw new HttpError(400, 'Порядок сортировки должен быть целым числом');
      }
      if (categoryId !== null && (!Number.isInteger(categoryId) || categoryId <= 0)) {
        throw new HttpError(400, 'Некорректная категория');
      }

      try {
        const rows = await sql`
          INSERT INTO menu_items (category_id, title, description, price, image_url, is_available, sort_order)
          VALUES (${categoryId}, ${title}, ${description}, ${price.toFixed(2)}, ${imageUrl}, ${isAvailable}, ${sortOrder})
          RETURNING id, category_id, title, description, price, image_url, is_available, sort_order
        `;
        return res.status(201).json({ item: rows[0] });
      } catch (err) {
        if (isPgCode(err, '23505')) {
          throw new HttpError(409, 'Блюдо с таким названием уже существует');
        }
        if (isPgCode(err, '23503')) {
          throw new HttpError(400, 'Указанная категория не найдена');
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
