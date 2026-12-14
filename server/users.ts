import type { AuthUser } from './auth.js';
import { HttpError } from './auth.js';
import { sql } from './db.js';

export interface DbUserProfile {
  id: number;
  telegram_id: number;
  username: string | null;
  first_name: string;
  last_name: string | null;
  full_name: string | null;
  phone: string | null;
  delivery_street: string | null;
  delivery_house: string | null;
  delivery_apartment: string | null;
  delivery_comment: string | null;
  last_fulfillment_type: 'delivery' | 'pickup';
  last_pickup_point: string | null;
}

export interface ProfileUpdateInput {
  fullName?: unknown;
  phone?: unknown;
  deliveryStreet?: unknown;
  deliveryHouse?: unknown;
  deliveryApartment?: unknown;
  deliveryComment?: unknown;
  lastFulfillmentType?: unknown;
  lastPickupPoint?: unknown;
}

function cleanOptionalText(val: unknown, maxLen: number): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : null;
}

function formatPmrDigits(eightDigits: string): string {
  return `+373 ${eightDigits.slice(0, 3)} ${eightDigits.slice(3, 5)}-${eightDigits.slice(5, 8)}`;
}

export function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, '');

  if (digits.length === 8 && /^[567]/.test(digits)) {
    return formatPmrDigits(digits);
  }
  if (digits.length === 9 && digits.startsWith('0') && /^[567]/.test(digits.slice(1))) {
    return formatPmrDigits(digits.slice(1));
  }
  if (digits.length === 11 && digits.startsWith('373')) {
    return formatPmrDigits(digits.slice(3));
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return trimmed.slice(0, 32);
  }

  throw new HttpError(400, 'Укажите номер телефона в формате +373 777 12-345');
}

export async function ensureUserProfile(user: AuthUser): Promise<DbUserProfile> {
  const defaultFullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || null;

  const rows = await sql`
    INSERT INTO users (telegram_id, username, first_name, last_name, full_name)
    VALUES (
      ${user.id},
      ${user.username ?? null},
      ${user.firstName || 'User'},
      ${user.lastName ?? null},
      ${defaultFullName}
    )
    ON CONFLICT (telegram_id) DO UPDATE SET
      username = EXCLUDED.username,
      first_name = EXCLUDED.first_name,
      last_name = EXCLUDED.last_name,
      full_name = COALESCE(users.full_name, EXCLUDED.full_name),
      updated_at = NOW()
    RETURNING
      id,
      telegram_id,
      username,
      first_name,
      last_name,
      full_name,
      phone,
      delivery_street,
      delivery_house,
      delivery_apartment,
      delivery_comment,
      last_fulfillment_type,
      last_pickup_point
  `;

  const row = rows[0];
  if (!row) {
    throw new HttpError(500, 'Не удалось сохранить профиль пользователя');
  }

  return {
    id: Number(row.id),
    telegram_id: Number(row.telegram_id),
    username: row.username ? String(row.username) : null,
    first_name: String(row.first_name),
    last_name: row.last_name ? String(row.last_name) : null,
    full_name: row.full_name ? String(row.full_name) : null,
    phone: row.phone ? String(row.phone) : null,
    delivery_street: row.delivery_street ? String(row.delivery_street) : null,
    delivery_house: row.delivery_house ? String(row.delivery_house) : null,
    delivery_apartment: row.delivery_apartment ? String(row.delivery_apartment) : null,
    delivery_comment: row.delivery_comment ? String(row.delivery_comment) : null,
    last_fulfillment_type: row.last_fulfillment_type === 'pickup' ? 'pickup' : 'delivery',
    last_pickup_point: row.last_pickup_point ? String(row.last_pickup_point) : null,
  };
}

export async function saveUserProfilePatch(
  userId: number,
  current: DbUserProfile,
  input: ProfileUpdateInput
): Promise<DbUserProfile> {
  const fullName =
    input.fullName !== undefined ? cleanOptionalText(input.fullName, 120) ?? null : current.full_name;
  const phone =
    input.phone !== undefined
      ? input.phone === null || input.phone === ''
        ? null
        : normalizePhone(input.phone)
      : current.phone;
  const deliveryStreet =
    input.deliveryStreet !== undefined
      ? cleanOptionalText(input.deliveryStreet, 160) ?? null
      : current.delivery_street;
  const deliveryHouse =
    input.deliveryHouse !== undefined
      ? cleanOptionalText(input.deliveryHouse, 40) ?? null
      : current.delivery_house;
  const deliveryApartment =
    input.deliveryApartment !== undefined
      ? cleanOptionalText(input.deliveryApartment, 40) ?? null
      : current.delivery_apartment;
  const deliveryComment =
    input.deliveryComment !== undefined
      ? cleanOptionalText(input.deliveryComment, 300) ?? null
      : current.delivery_comment;

  let lastFulfillmentType: 'delivery' | 'pickup' = current.last_fulfillment_type;
  if (input.lastFulfillmentType === 'delivery' || input.lastFulfillmentType === 'pickup') {
    lastFulfillmentType = input.lastFulfillmentType;
  }

  const lastPickupPoint =
    input.lastPickupPoint !== undefined
      ? cleanOptionalText(input.lastPickupPoint, 160) ?? null
      : current.last_pickup_point;

  const updated = await sql`
    UPDATE users
    SET
      full_name = ${fullName},
      phone = ${phone},
      delivery_street = ${deliveryStreet},
      delivery_house = ${deliveryHouse},
      delivery_apartment = ${deliveryApartment},
      delivery_comment = ${deliveryComment},
      last_fulfillment_type = ${lastFulfillmentType},
      last_pickup_point = ${lastPickupPoint},
      updated_at = NOW()
    WHERE id = ${userId}
    RETURNING
      id,
      telegram_id,
      username,
      first_name,
      last_name,
      full_name,
      phone,
      delivery_street,
      delivery_house,
      delivery_apartment,
      delivery_comment,
      last_fulfillment_type,
      last_pickup_point
  `;

  const row = updated[0];
  return {
    id: Number(row.id),
    telegram_id: Number(row.telegram_id),
    username: row.username ? String(row.username) : null,
    first_name: String(row.first_name),
    last_name: row.last_name ? String(row.last_name) : null,
    full_name: row.full_name ? String(row.full_name) : null,
    phone: row.phone ? String(row.phone) : null,
    delivery_street: row.delivery_street ? String(row.delivery_street) : null,
    delivery_house: row.delivery_house ? String(row.delivery_house) : null,
    delivery_apartment: row.delivery_apartment ? String(row.delivery_apartment) : null,
    delivery_comment: row.delivery_comment ? String(row.delivery_comment) : null,
    last_fulfillment_type: row.last_fulfillment_type === 'pickup' ? 'pickup' : 'delivery',
    last_pickup_point: row.last_pickup_point ? String(row.last_pickup_point) : null,
  };
}
