import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '../../server/db.js';
import { HttpError, requireAdminRequest, sendApiError } from '../../server/auth.js';
import { loadModifiersCatalog, validateHttpsImageUrl } from '../../server/catalog.js';

function isPgCode(err: unknown, code: string): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === code;
}

type ModifierType = 'size' | 'addon' | 'sauce' | 'exclusion';

function parseModifierType(raw: unknown): ModifierType {
  if (raw === 'size' || raw === 'addon' || raw === 'sauce' || raw === 'exclusion') {
    return raw;
  }
  throw new HttpError(400, 'Некорректный тип модификатора');
}

async function handleModifiersRequest(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'GET') {
    const modifiers = await loadModifiersCatalog(true);
    return res.status(200).json({ modifiers });
  }

  const type = parseModifierType(req.query?.type ?? req.body?.type);

  if (req.method === 'POST') {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 80) {
      throw new HttpError(400, 'Название должно быть от 1 до 80 символов');
    }
    const isAvailable = req.body?.is_available !== undefined ? Boolean(req.body.is_available) : true;
    const sortOrder = req.body?.sort_order !== undefined ? Number(req.body.sort_order) : 0;
    if (!Number.isInteger(sortOrder)) {
      throw new HttpError(400, 'Порядок сортировки должен быть целым числом');
    }

    try {
      if (type === 'size') {
        const priceDelta = Number(req.body?.price_delta ?? req.body?.price ?? 0);
        if (!Number.isFinite(priceDelta) || priceDelta < -5000 || priceDelta > 50000) {
          throw new HttpError(400, 'Некорректная наценка за размер');
        }
        const code =
          typeof req.body?.code === 'string' && req.body.code.trim()
            ? req.body.code.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40)
            : `size_${Date.now()}`;
        const isDefault = Boolean(req.body?.is_default);
        if (isDefault) {
          await sql`UPDATE menu_sizes SET is_default = FALSE`;
        }
        const rows = await sql`
          INSERT INTO menu_sizes (code, name, price_delta, is_default, is_available, sort_order)
          VALUES (${code}, ${name}, ${priceDelta.toFixed(2)}, ${isDefault}, ${isAvailable}, ${sortOrder})
          RETURNING *
        `;
        return res.status(201).json({ item: rows[0] });
      }

      if (type === 'addon') {
        const price = Number(req.body?.price ?? 0);
        if (!Number.isFinite(price) || price < 0 || price > 50000) {
          throw new HttpError(400, 'Цена добавки не может быть отрицательной');
        }
        const rows = await sql`
          INSERT INTO menu_addons (name, price, is_available, sort_order)
          VALUES (${name}, ${price.toFixed(2)}, ${isAvailable}, ${sortOrder})
          RETURNING *
        `;
        return res.status(201).json({ item: rows[0] });
      }

      if (type === 'sauce') {
        const price = Number(req.body?.price ?? 0);
        if (!Number.isFinite(price) || price < 0 || price > 50000) {
          throw new HttpError(400, 'Цена соуса не может быть отрицательной');
        }
        const isDefault = Boolean(req.body?.is_default);
        const rows = await sql`
          INSERT INTO menu_sauces (name, price, is_default, is_available, sort_order)
          VALUES (${name}, ${price.toFixed(2)}, ${isDefault}, ${isAvailable}, ${sortOrder})
          RETURNING *
        `;
        return res.status(201).json({ item: rows[0] });
      }

      const rows = await sql`
        INSERT INTO menu_exclusions (name, is_available, sort_order)
        VALUES (${name}, ${isAvailable}, ${sortOrder})
        RETURNING *
      `;
      return res.status(201).json({ item: rows[0] });
    } catch (err) {
      if (isPgCode(err, '23505')) {
        throw new HttpError(409, 'Элемент с таким названием уже существует');
      }
      throw err;
    }
  }

  if (req.method === 'PATCH') {
    const id = Number(req.body?.id ?? req.query?.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Некорректный ID');
    }

    try {
      if (type === 'size') {
        const existingRows = await sql`SELECT * FROM menu_sizes WHERE id = ${id} LIMIT 1`;
        const existing = existingRows[0];
        if (!existing) throw new HttpError(404, 'Размер не найден');

        const name =
          req.body?.name !== undefined ? String(req.body.name).trim() : String(existing.name);
        if (!name || name.length > 80) {
          throw new HttpError(400, 'Название должно быть от 1 до 80 символов');
        }
        const priceDelta =
          req.body?.price_delta !== undefined
            ? Number(req.body.price_delta)
            : req.body?.price !== undefined
              ? Number(req.body.price)
              : Number(existing.price_delta);
        if (!Number.isFinite(priceDelta) || priceDelta < -5000 || priceDelta > 50000) {
          throw new HttpError(400, 'Некорректная наценка за размер');
        }
        const isAvailable =
          req.body?.is_available !== undefined
            ? Boolean(req.body.is_available)
            : Boolean(existing.is_available);
        const isDefault =
          req.body?.is_default !== undefined
            ? Boolean(req.body.is_default)
            : Boolean(existing.is_default);
        const sortOrder =
          req.body?.sort_order !== undefined
            ? Number(req.body.sort_order)
            : Number(existing.sort_order);

        if (isDefault) {
          await sql`UPDATE menu_sizes SET is_default = FALSE WHERE id <> ${id}`;
        }

        const rows = await sql`
          UPDATE menu_sizes
          SET name = ${name}, price_delta = ${priceDelta.toFixed(2)}, is_default = ${isDefault}, is_available = ${isAvailable}, sort_order = ${sortOrder}
          WHERE id = ${id}
          RETURNING *
        `;
        return res.status(200).json({ item: rows[0] });
      }

      if (type === 'addon') {
        const existingRows = await sql`SELECT * FROM menu_addons WHERE id = ${id} LIMIT 1`;
        const existing = existingRows[0];
        if (!existing) throw new HttpError(404, 'Добавка не найдена');

        const name =
          req.body?.name !== undefined ? String(req.body.name).trim() : String(existing.name);
        if (!name || name.length > 80) {
          throw new HttpError(400, 'Название должно быть от 1 до 80 символов');
        }
        const price =
          req.body?.price !== undefined ? Number(req.body.price) : Number(existing.price);
        if (!Number.isFinite(price) || price < 0 || price > 50000) {
          throw new HttpError(400, 'Некорректная цена добавки');
        }
        const isAvailable =
          req.body?.is_available !== undefined
            ? Boolean(req.body.is_available)
            : Boolean(existing.is_available);
        const sortOrder =
          req.body?.sort_order !== undefined
            ? Number(req.body.sort_order)
            : Number(existing.sort_order);

        const rows = await sql`
          UPDATE menu_addons
          SET name = ${name}, price = ${price.toFixed(2)}, is_available = ${isAvailable}, sort_order = ${sortOrder}
          WHERE id = ${id}
          RETURNING *
        `;
        return res.status(200).json({ item: rows[0] });
      }

      if (type === 'sauce') {
        const existingRows = await sql`SELECT * FROM menu_sauces WHERE id = ${id} LIMIT 1`;
        const existing = existingRows[0];
        if (!existing) throw new HttpError(404, 'Соус не найден');

        const name =
          req.body?.name !== undefined ? String(req.body.name).trim() : String(existing.name);
        if (!name || name.length > 80) {
          throw new HttpError(400, 'Название должно быть от 1 до 80 символов');
        }
        const price =
          req.body?.price !== undefined ? Number(req.body.price) : Number(existing.price);
        if (!Number.isFinite(price) || price < 0 || price > 50000) {
          throw new HttpError(400, 'Некорректная цена соуса');
        }
        const isAvailable =
          req.body?.is_available !== undefined
            ? Boolean(req.body.is_available)
            : Boolean(existing.is_available);
        const isDefault =
          req.body?.is_default !== undefined
            ? Boolean(req.body.is_default)
            : Boolean(existing.is_default);
        const sortOrder =
          req.body?.sort_order !== undefined
            ? Number(req.body.sort_order)
            : Number(existing.sort_order);

        const rows = await sql`
          UPDATE menu_sauces
          SET name = ${name}, price = ${price.toFixed(2)}, is_default = ${isDefault}, is_available = ${isAvailable}, sort_order = ${sortOrder}
          WHERE id = ${id}
          RETURNING *
        `;
        return res.status(200).json({ item: rows[0] });
      }

      const existingRows = await sql`SELECT * FROM menu_exclusions WHERE id = ${id} LIMIT 1`;
      const existing = existingRows[0];
      if (!existing) throw new HttpError(404, 'Опция не найдена');

      const name =
        req.body?.name !== undefined ? String(req.body.name).trim() : String(existing.name);
      if (!name || name.length > 80) {
        throw new HttpError(400, 'Название должно быть от 1 до 80 символов');
      }
      const isAvailable =
        req.body?.is_available !== undefined
          ? Boolean(req.body.is_available)
          : Boolean(existing.is_available);
      const sortOrder =
        req.body?.sort_order !== undefined
          ? Number(req.body.sort_order)
          : Number(existing.sort_order);

      const rows = await sql`
        UPDATE menu_exclusions
        SET name = ${name}, is_available = ${isAvailable}, sort_order = ${sortOrder}
        WHERE id = ${id}
        RETURNING *
      `;
      return res.status(200).json({ item: rows[0] });
    } catch (err) {
      if (isPgCode(err, '23505')) {
        throw new HttpError(409, 'Элемент с таким названием уже существует');
      }
      throw err;
    }
  }

  if (req.method === 'DELETE') {
    const id = Number(req.query?.id ?? req.body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Некорректный ID');
    }

    if (type === 'size') {
      const deleted = await sql`DELETE FROM menu_sizes WHERE id = ${id} RETURNING id`;
      if (deleted.length === 0) throw new HttpError(404, 'Размер не найден');
    } else if (type === 'addon') {
      const deleted = await sql`DELETE FROM menu_addons WHERE id = ${id} RETURNING id`;
      if (deleted.length === 0) throw new HttpError(404, 'Добавка не найдена');
    } else if (type === 'sauce') {
      const deleted = await sql`DELETE FROM menu_sauces WHERE id = ${id} RETURNING id`;
      if (deleted.length === 0) throw new HttpError(404, 'Соус не найден');
    } else {
      const deleted = await sql`DELETE FROM menu_exclusions WHERE id = ${id} RETURNING id`;
      if (deleted.length === 0) throw new HttpError(404, 'Опция не найдена');
    }

    return res.status(200).json({ ok: true });
  }

  res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
  return res.status(405).json({ error: 'Method Not Allowed' });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    requireAdminRequest(req);

    if (req.query?.scope === 'modifiers') {
      return await handleModifiersRequest(req, res);
    }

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
          mi.is_customizable,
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
      const imageUrl = validateHttpsImageUrl(req.body?.image_url);
      const isAvailable =
        req.body?.is_available !== undefined ? Boolean(req.body.is_available) : true;
      const isCustomizable =
        req.body?.is_customizable !== undefined ? Boolean(req.body.is_customizable) : true;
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
          INSERT INTO menu_items (
            category_id,
            title,
            description,
            price,
            image_url,
            is_available,
            is_customizable,
            sort_order
          )
          VALUES (
            ${categoryId},
            ${title},
            ${description},
            ${price.toFixed(2)},
            ${imageUrl},
            ${isAvailable},
            ${isCustomizable},
            ${sortOrder}
          )
          RETURNING id, category_id, title, description, price, image_url, is_available, is_customizable, sort_order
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
