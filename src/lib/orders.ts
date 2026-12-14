export interface AuthUser {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  isAdmin: boolean;
}

export interface UserProfile {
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

export interface Category {
  id: number;
  name: string;
  sort_order: number;
}

export interface MenuItem {
  id: number;
  category_id: number | null;
  category_name?: string | null;
  title: string;
  description: string;
  price: string | number;
  image_url: string | null;
  is_available?: boolean;
  is_customizable?: boolean;
  sort_order?: number;
}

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

export interface PickupPoint {
  id: string;
  name: string;
  address: string;
  hours: string;
}

export interface DeliveryConfig {
  fee: number;
  freeFrom: number;
}

export interface CartItem {
  id: number;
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

export interface OrderLine {
  menu_item_id: number;
  title: string;
  quantity: number;
  unit_price: string | number;
  size_name?: string | null;
  addons?: Array<{ id: number; name: string; price: number }>;
  sauces?: Array<{ id: number; name: string; price: number }>;
  exclusions?: Array<{ id: number; name: string }>;
  config_summary?: string | null;
}

export interface OrderSummary {
  id: number;
  status: string;
  total_price: string | number;
  subtotal_price?: string | number;
  delivery_price?: string | number;
  discount_price?: string | number;
  fulfillment_type?: 'delivery' | 'pickup';
  pickup_point?: string | null;
  delivery_street?: string | null;
  delivery_house?: string | null;
  delivery_apartment?: string | null;
  comment: string | null;
  created_at: string;
  updated_at?: string;
  items_count: number;
}

export interface OrderInfo {
  id: number;
  status: string;
  total_price: string | number;
  subtotal_price?: string | number;
  delivery_price?: string | number;
  discount_price?: string | number;
  fulfillment_type?: 'delivery' | 'pickup';
  pickup_point?: string | null;
  delivery_street?: string | null;
  delivery_house?: string | null;
  delivery_apartment?: string | null;
  delivery_comment?: string | null;
  customer_full_name?: string | null;
  customer_phone?: string | null;
  comment: string | null;
  created_at: string;
}

export interface AdminDashboardSummary {
  newCount: number;
  inProgressCount: number;
  completedCount: number;
  cancelledCount: number;
  todayOrdersCount: number;
  todayRevenue: number;
}

export const STATUS_LABELS: Record<string, string> = {
  new: 'Новый',
  accepted: 'Принят',
  cooking: 'Готовится',
  ready: 'Готов к выдаче',
  delivering: 'Передан курьеру',
  done: 'Выполнен',
  completed: 'Выполнен',
  cancelled: 'Отменён',
};

export const OPERATOR_STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'accepted', label: 'Принят' },
  { value: 'cooking', label: 'Готовится' },
  { value: 'ready', label: 'Готов к выдаче' },
  { value: 'delivering', label: 'Передан курьеру' },
  { value: 'completed', label: 'Выполнен' },
  { value: 'done', label: 'Доставлен' },
  { value: 'cancelled', label: 'Отменить' },
];

export const CLOSED_STATUSES = new Set(['done', 'completed', 'cancelled']);

export function isHttpsImageUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatOrderDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatPrice(value: string | number): string {
  return `${Math.round(Number(value) || 0)} руб.`;
}

export function formatDeltaPrice(delta: number): string {
  if (delta === 0) return 'Базовая';
  return delta > 0 ? `+${Math.round(delta)} руб.` : `${Math.round(delta)} руб.`;
}

export function isValidPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 8 && /^[567]/.test(digits)) return true;
  if (digits.length === 9 && digits.startsWith('0') && /^[567]/.test(digits.slice(1))) return true;
  if (digits.length === 11 && digits.startsWith('373')) return true;
  return digits.length >= 10 && digits.length <= 15;
}
