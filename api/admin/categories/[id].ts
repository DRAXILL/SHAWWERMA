import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../../../server/db.js';
import { getRequestUrl, HttpError, requireAdminRequest, sendApiError } from '../../../server/auth.js';

function parseId(req: VercelRequest): number {
  const queryId = Array.isArray(req.query?.id) ? req.query.id[0] : req.query?.id;
  const pathLast = new URL(getRequestUrl(req)).pathname.split('/').pop();
  const id = Number(queryId ?? pathLast);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Некорректный ID категории');
  }
  return id;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    requireAdminRequest(req);
    const categoryId = parseId(req);

    if (req.method === 'PATCH') {
      const existingRows = await sql`
        SELECT id, name, sort_order
        FROM categories
        WHERE id = ${categoryId}
        LIMIT 1
      `;
      const existing = existingRows[0];
      if (!existing) {
        throw new HttpError(404, 'Категория не найдена');
      }

      const nextName =
        req.body?.name !== undefined
          ? typeof req.body.name === 'string'
            ? req.body.name.trim()
            : ''
          : String(existing.name);

      if (!nextName || nextName.length > 80) {
        throw new HttpError(400, 'Название категории должно быть от 1 до 80 символов');
      }

      const nextSortRaw = req.body?.sort_order ?? req.body?.sortOrder ?? existing.sort_order;
      const nextSort = Number(nextSortRaw);
      if (!Number.isInteger(nextSort)) {
        throw new HttpError(400, 'Порядок сортировки должен быть целым числом');
      }

      try {
        const updated = await sql`
          UPDATE categories
          SET name = ${nextName}, sort_order = ${nextSort}
          WHERE id = ${categoryId}
          RETURNING id, name, sort_order
        `;
        return res.status(200).json({ category: updated[0] });
      } catch (err) {
        if (typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505') {
          throw new HttpError(409, 'Категория с таким названием уже существует');
        }
        throw err;
      }
    }

    if (req.method === 'DELETE') {
      const deleted = await sql`
        DELETE FROM categories
        WHERE id = ${categoryId}
        RETURNING id
      `;
      if (deleted.length === 0) {
        throw new HttpError(404, 'Категория не найдена');
      }
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'PATCH, DELETE');
    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    return sendApiError(res, err);
  }
}
