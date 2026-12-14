import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../../../server/db.js';
import { getRequestUrl, HttpError, requireAdminRequest, sendApiError } from '../../../server/auth.js';
import { validateHttpsImageUrl } from '../../../server/catalog.js';

function parseId(req: VercelRequest): number {
  const queryId = Array.isArray(req.query?.id) ? req.query.id[0] : req.query?.id;
  const pathLast = new URL(getRequestUrl(req)).pathname.split('/').pop();
  const id = Number(queryId ?? pathLast);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Некорректный ID блюда');
  }
  return id;
}

function isPgCode(err: unknown, code: string): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === code;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    requireAdminRequest(req);
    const itemId = parseId(req);

    if (req.method === 'PATCH') {
      const existingRows = await sql`
        SELECT id, category_id, title, description, price, image_url, is_available, is_customizable, sort_order
        FROM menu_items
        WHERE id = ${itemId}
        LIMIT 1
      `;
      const existing = existingRows[0];
      if (!existing) {
        throw new HttpError(404, 'Блюдо не найдено');
      }

      const title =
        req.body?.title !== undefined
          ? typeof req.body.title === 'string'
            ? req.body.title.trim()
            : ''
          : String(existing.title);
      if (!title || title.length > 120) {
        throw new HttpError(400, 'Название блюда должно быть от 1 до 120 символов');
      }

      const description =
        req.body?.description !== undefined
          ? typeof req.body.description === 'string'
            ? req.body.description.trim().slice(0, 500)
            : ''
          : String(existing.description ?? '');

      const price =
        req.body?.price !== undefined ? Number(req.body.price) : Number(existing.price);
      if (!Number.isFinite(price) || price <= 0 || price > 100000) {
        throw new HttpError(400, 'Цена должна быть положительным числом');
      }

      const rawCategoryId =
        req.body?.category_id !== undefined
          ? req.body.category_id
          : req.body?.categoryId !== undefined
            ? req.body.categoryId
            : existing.category_id;
      const categoryId =
        rawCategoryId === null || rawCategoryId === '' ? null : Number(rawCategoryId);
      if (categoryId !== null && (!Number.isInteger(categoryId) || categoryId <= 0)) {
        throw new HttpError(400, 'Некорректная категория');
      }

      const imageUrl =
        req.body?.image_url !== undefined
          ? validateHttpsImageUrl(req.body.image_url)
          : existing.image_url;

      const isAvailable =
        req.body?.is_available !== undefined
          ? Boolean(req.body.is_available)
          : Boolean(existing.is_available);

      const isCustomizable =
        req.body?.is_customizable !== undefined
          ? Boolean(req.body.is_customizable)
          : existing.is_customizable === undefined
            ? true
            : Boolean(existing.is_customizable);

      const sortOrder =
        req.body?.sort_order !== undefined
          ? Number(req.body.sort_order)
          : Number(existing.sort_order ?? 0);
      if (!Number.isInteger(sortOrder)) {
        throw new HttpError(400, 'Порядок сортировки должен быть целым числом');
      }

      try {
        const updated = await sql`
          UPDATE menu_items
          SET
            category_id = ${categoryId},
            title = ${title},
            description = ${description},
            price = ${price.toFixed(2)},
            image_url = ${imageUrl},
            is_available = ${isAvailable},
            is_customizable = ${isCustomizable},
            sort_order = ${sortOrder}
          WHERE id = ${itemId}
          RETURNING id, category_id, title, description, price, image_url, is_available, is_customizable, sort_order
        `;
        return res.status(200).json({ item: updated[0] });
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

    if (req.method === 'DELETE') {
      try {
        const deleted = await sql`
          DELETE FROM menu_items
          WHERE id = ${itemId}
          RETURNING id
        `;
        if (deleted.length === 0) {
          throw new HttpError(404, 'Блюдо не найдено');
        }
        return res.status(200).json({ ok: true });
      } catch (err) {
        if (isPgCode(err, '23503')) {
          throw new HttpError(409, 'Блюдо уже есть в заказах — скройте его вместо удаления');
        }
        throw err;
      }
    }

    res.setHeader('Allow', 'PATCH, DELETE');
    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    return sendApiError(res, err);
  }
}
