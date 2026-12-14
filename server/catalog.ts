import { HttpError } from './auth.js';
import { sql } from './db.js';

export const DELIVERY_FEE = 25;
export const FREE_DELIVERY_FROM = 250;

export interface PickupPoint {
  id: string;
  name: string;
  address: string;
  hours: string;
}

export const PICKUP_POINTS: PickupPoint[] = [
  {
    id: 'tiraspol',
    name: 'SHAWWERMA Тирасполь',
    address: 'г. Тирасполь, ул. 25 Октября, 78',
    hours: 'Ежедневно 10:00 – 23:00',
  },
  {
    id: 'bendery',
    name: 'SHAWWERMA Бендеры',
    address: 'г. Бендеры, ул. Ленина, 15',
    hours: 'Ежедневно 10:00 – 22:30',
  },
];

export interface SizeOption {
  id: number;
  code: string;
  name: string;
  price_delta: number;
  is_default: boolean;
  is_available: boolean;
  sort_order: number;
}

export interface AddonOption {
  id: number;
  name: string;
  price: number;
  is_available: boolean;
  sort_order: number;
}

export interface SauceOption {
  id: number;
  name: string;
  price: number;
  is_default: boolean;
  is_available: boolean;
  sort_order: number;
}

export interface ExclusionOption {
  id: number;
  name: string;
  is_available: boolean;
  sort_order: number;
}

export interface ModifiersCatalog {
  sizes: SizeOption[];
  addons: AddonOption[];
  sauces: SauceOption[];
  exclusions: ExclusionOption[];
}

export interface RawConfigItem {
  menuItemId?: unknown;
  menu_item_id?: unknown;
  itemId?: unknown;
  sizeId?: unknown;
  size_id?: unknown;
  addonIds?: unknown;
  addon_ids?: unknown;
  sauceIds?: unknown;
  sauce_ids?: unknown;
  exclusionIds?: unknown;
  exclusion_ids?: unknown;
  quantity?: unknown;
}

export interface ResolvedConfigItem {
  menuItemId: number;
  title: string;
  imageUrl: string | null;
  basePrice: number;
  isCustomizable: boolean;
  sizeId: number | null;
  sizeName: string | null;
  sizePriceDelta: number;
  addonIds: number[];
  addons: Array<{ id: number; name: string; price: number }>;
  sauceIds: number[];
  sauces: Array<{ id: number; name: string; price: number }>;
  exclusionIds: number[];
  exclusions: Array<{ id: number; name: string }>;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  configHash: string;
  configSummary: string;
}

export function validateHttpsImageUrl(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') {
    throw new HttpError(400, 'Некорректный формат ссылки на фото');
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > 500) {
    throw new HttpError(400, 'Ссылка на фото слишком длинная');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new HttpError(400, 'Фото должно быть корректным URL с https://');
  }
  if (parsed.protocol !== 'https:') {
    throw new HttpError(400, 'Фото разрешено загружать только по https://');
  }
  return parsed.toString();
}

export function normalizeIdArray(raw: unknown, maxItems = 20): number[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  for (const val of raw) {
    const num = Number(val);
    if (Number.isInteger(num) && num > 0) {
      seen.add(num);
      if (seen.size >= maxItems) break;
    }
  }
  return Array.from(seen).sort((a, b) => a - b);
}

export function buildConfigHash(
  menuItemId: number,
  sizeId: number | null,
  addonIds: number[],
  sauceIds: number[],
  exclusionIds: number[]
): string {
  return [
    `m:${menuItemId}`,
    `sz:${sizeId ?? 0}`,
    `ad:${addonIds.join(',')}`,
    `sc:${sauceIds.join(',')}`,
    `ex:${exclusionIds.join(',')}`,
  ].join('|');
}

export function buildConfigSummary(params: {
  sizeName: string | null;
  addons: Array<{ name: string }>;
  sauces: Array<{ name: string }>;
  exclusions: Array<{ name: string }>;
}): string {
  const parts: string[] = [];
  if (params.sizeName) parts.push(params.sizeName);
  if (params.sauces.length > 0) {
    parts.push(`Соус: ${params.sauces.map((s) => s.name).join(', ')}`);
  }
  if (params.addons.length > 0) {
    parts.push(`+ ${params.addons.map((a) => a.name).join(', ')}`);
  }
  if (params.exclusions.length > 0) {
    parts.push(params.exclusions.map((e) => e.name).join(', '));
  }
  return parts.join(' · ');
}

export async function loadModifiersCatalog(includeUnavailable = false): Promise<ModifiersCatalog> {
  const [sizesRows, addonsRows, saucesRows, exclusionsRows] = await Promise.all([
    includeUnavailable
      ? sql`SELECT id, code, name, price_delta, is_default, is_available, sort_order FROM menu_sizes ORDER BY sort_order ASC, id ASC`
      : sql`SELECT id, code, name, price_delta, is_default, is_available, sort_order FROM menu_sizes WHERE is_available = TRUE ORDER BY sort_order ASC, id ASC`,
    includeUnavailable
      ? sql`SELECT id, name, price, is_available, sort_order FROM menu_addons ORDER BY sort_order ASC, id ASC`
      : sql`SELECT id, name, price, is_available, sort_order FROM menu_addons WHERE is_available = TRUE ORDER BY sort_order ASC, id ASC`,
    includeUnavailable
      ? sql`SELECT id, name, price, is_default, is_available, sort_order FROM menu_sauces ORDER BY sort_order ASC, id ASC`
      : sql`SELECT id, name, price, is_default, is_available, sort_order FROM menu_sauces WHERE is_available = TRUE ORDER BY sort_order ASC, id ASC`,
    includeUnavailable
      ? sql`SELECT id, name, is_available, sort_order FROM menu_exclusions ORDER BY sort_order ASC, id ASC`
      : sql`SELECT id, name, is_available, sort_order FROM menu_exclusions WHERE is_available = TRUE ORDER BY sort_order ASC, id ASC`,
  ]);

  return {
    sizes: sizesRows.map((r) => ({
      id: Number(r.id),
      code: String(r.code),
      name: String(r.name),
      price_delta: Number(r.price_delta),
      is_default: Boolean(r.is_default),
      is_available: Boolean(r.is_available),
      sort_order: Number(r.sort_order),
    })),
    addons: addonsRows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      price: Number(r.price),
      is_available: Boolean(r.is_available),
      sort_order: Number(r.sort_order),
    })),
    sauces: saucesRows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      price: Number(r.price),
      is_default: Boolean(r.is_default),
      is_available: Boolean(r.is_available),
      sort_order: Number(r.sort_order),
    })),
    exclusions: exclusionsRows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      is_available: Boolean(r.is_available),
      sort_order: Number(r.sort_order),
    })),
  };
}

export async function resolveConfiguredItems(rawItems: RawConfigItem[]): Promise<ResolvedConfigItem[]> {
  if (rawItems.length === 0) return [];

  const parsedInput = rawItems.map((row) => {
    const menuItemId = Number(row?.menuItemId ?? row?.menu_item_id ?? row?.itemId);
    const quantity = Number(row?.quantity ?? 1);
    const rawSizeId = row?.sizeId ?? row?.size_id;
    const sizeId =
      rawSizeId === null || rawSizeId === undefined || rawSizeId === '' ? null : Number(rawSizeId);

    if (!Number.isInteger(menuItemId) || menuItemId <= 0) {
      throw new HttpError(400, 'Некорректный ID блюда');
    }
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 50) {
      throw new HttpError(400, 'Некорректное количество (допустимо от 1 до 50)');
    }
    if (sizeId !== null && (!Number.isInteger(sizeId) || sizeId <= 0)) {
      throw new HttpError(400, 'Некорректный размер блюда');
    }

    return {
      menuItemId,
      sizeId,
      addonIds: normalizeIdArray(row?.addonIds ?? row?.addon_ids),
      sauceIds: normalizeIdArray(row?.sauceIds ?? row?.sauce_ids),
      exclusionIds: normalizeIdArray(row?.exclusionIds ?? row?.exclusion_ids),
      quantity,
    };
  });

  const itemIds = Array.from(new Set(parsedInput.map((x) => x.menuItemId)));
  const [dbItems, catalog] = await Promise.all([
    sql`
      SELECT id, title, price, image_url, is_available, is_customizable
      FROM menu_items
      WHERE id = ANY(${itemIds})
    `,
    loadModifiersCatalog(false),
  ]);

  const itemMap = new Map<
    number,
    {
      id: number;
      title: string;
      price: number;
      imageUrl: string | null;
      isAvailable: boolean;
      isCustomizable: boolean;
    }
  >();

  for (const row of dbItems) {
    itemMap.set(Number(row.id), {
      id: Number(row.id),
      title: String(row.title),
      price: Number(row.price),
      imageUrl: row.image_url ? String(row.image_url) : null,
      isAvailable: Boolean(row.is_available),
      isCustomizable: row.is_customizable === undefined ? true : Boolean(row.is_customizable),
    });
  }

  const sizeMap = new Map(catalog.sizes.map((s) => [s.id, s]));
  const defaultSize = catalog.sizes.find((s) => s.is_default) ?? catalog.sizes[0] ?? null;
  const addonMap = new Map(catalog.addons.map((a) => [a.id, a]));
  const sauceMap = new Map(catalog.sauces.map((s) => [s.id, s]));
  const exclusionMap = new Map(catalog.exclusions.map((e) => [e.id, e]));

  const mergedByHash = new Map<string, ResolvedConfigItem>();

  for (const entry of parsedInput) {
    const dbItem = itemMap.get(entry.menuItemId);
    if (!dbItem) {
      throw new HttpError(400, `Блюдо #${entry.menuItemId} не найдено`);
    }
    if (!dbItem.isAvailable) {
      throw new HttpError(400, `Блюдо «${dbItem.title}» сейчас недоступно`);
    }

    let resolvedSize: SizeOption | null = null;
    if (dbItem.isCustomizable) {
      if (entry.sizeId !== null) {
        resolvedSize = sizeMap.get(entry.sizeId) ?? null;
        if (!resolvedSize) {
          throw new HttpError(400, 'Выбранный размер недоступен');
        }
      } else {
        resolvedSize = defaultSize;
      }
    }

    const addons: Array<{ id: number; name: string; price: number }> = [];
    if (dbItem.isCustomizable) {
      for (const id of entry.addonIds) {
        const found = addonMap.get(id);
        if (!found) throw new HttpError(400, 'Одна из выбранных добавок недоступна');
        addons.push({ id: found.id, name: found.name, price: found.price });
      }
    }

    const sauces: Array<{ id: number; name: string; price: number }> = [];
    if (dbItem.isCustomizable) {
      for (const id of entry.sauceIds) {
        const found = sauceMap.get(id);
        if (!found) throw new HttpError(400, 'Один из выбранных соусов недоступен');
        sauces.push({ id: found.id, name: found.name, price: found.price });
      }
    }

    const exclusions: Array<{ id: number; name: string }> = [];
    if (dbItem.isCustomizable) {
      for (const id of entry.exclusionIds) {
        const found = exclusionMap.get(id);
        if (!found) throw new HttpError(400, 'Одно из выбранных исключений недоступно');
        exclusions.push({ id: found.id, name: found.name });
      }
    }

    const sizeDelta = resolvedSize ? resolvedSize.price_delta : 0;
    const addonsSum = addons.reduce((acc, a) => acc + a.price, 0);
    const saucesSum = sauces.reduce((acc, s) => acc + s.price, 0);
    const unitPrice = Math.max(1, dbItem.price + sizeDelta + addonsSum + saucesSum);

    const addonIds = addons.map((a) => a.id);
    const sauceIds = sauces.map((s) => s.id);
    const exclusionIds = exclusions.map((e) => e.id);
    const sizeId = resolvedSize ? resolvedSize.id : null;
    const configHash = buildConfigHash(dbItem.id, sizeId, addonIds, sauceIds, exclusionIds);
    const configSummary = buildConfigSummary({
      sizeName: resolvedSize ? resolvedSize.name : null,
      addons,
      sauces,
      exclusions,
    });

    const existing = mergedByHash.get(configHash);
    if (existing) {
      const nextQty = existing.quantity + entry.quantity;
      if (nextQty > 50) {
        throw new HttpError(400, 'Максимум 50 одинаковых позиций в заказе');
      }
      existing.quantity = nextQty;
      existing.lineTotal = existing.unitPrice * nextQty;
    } else {
      mergedByHash.set(configHash, {
        menuItemId: dbItem.id,
        title: dbItem.title,
        imageUrl: dbItem.imageUrl,
        basePrice: dbItem.price,
        isCustomizable: dbItem.isCustomizable,
        sizeId,
        sizeName: resolvedSize ? resolvedSize.name : null,
        sizePriceDelta: sizeDelta,
        addonIds,
        addons,
        sauceIds,
        sauces,
        exclusionIds,
        exclusions,
        quantity: entry.quantity,
        unitPrice,
        lineTotal: unitPrice * entry.quantity,
        configHash,
        configSummary,
      });
    }
  }

  return Array.from(mergedByHash.values());
}

export function calculateOrderTotals(
  subtotalPrice: number,
  fulfillmentType: 'delivery' | 'pickup'
): {
  subtotalPrice: number;
  deliveryPrice: number;
  discountPrice: number;
  totalPrice: number;
} {
  const deliveryPrice =
    fulfillmentType === 'delivery' && subtotalPrice > 0 && subtotalPrice < FREE_DELIVERY_FROM
      ? DELIVERY_FEE
      : 0;
  const discountPrice = 0;
  const totalPrice = Math.max(0, subtotalPrice + deliveryPrice - discountPrice);
  return { subtotalPrice, deliveryPrice, discountPrice, totalPrice };
}
