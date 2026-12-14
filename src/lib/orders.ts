export interface AuthUser {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  isAdmin: boolean;
}

export interface Category {
  id: number;
  name: string;
  sort_order: number;
}

export interface MenuItem {
  id: number;
  category_id: number | null;
  title: string;
  description: string;
  price: string | number;
  image_url: string | null;
  is_available?: boolean;
  sort_order?: number;
}

export interface OrderLine {
  menu_item_id: number;
  title: string;
  quantity: number;
  unit_price: string | number;
}

export const STATUS_LABELS: Record<string, string> = {
  new: 'Принят, ожидает приготовления',
  accepted: 'Принят',
  cooking: 'Готовим на гриле',
  delivering: 'В пути',
  ready: 'Готов к выдаче',
  done: 'Доставлен',
  completed: 'Выдан',
  cancelled: 'Отменён',
};

export const OPERATOR_STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'accepted', label: 'Принят' },
  { value: 'cooking', label: 'Готовится' },
  { value: 'ready', label: 'Готов' },
  { value: 'delivering', label: 'В пути' },
  { value: 'completed', label: 'Выдан' },
  { value: 'done', label: 'Доставлен' },
  { value: 'cancelled', label: 'Отменить' },
];

export const CLOSED_STATUSES = new Set(['done', 'completed', 'cancelled']);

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
  return `${Number(value).toFixed(0)} ₽`;
}
