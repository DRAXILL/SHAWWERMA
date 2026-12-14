import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { FoodImage } from '../components/FoodImage';
import { useBackButton } from '../components/useBackButton';
import { useAppState } from '../context/useAppState';
import {
  CLOSED_STATUSES,
  formatDeltaPrice,
  formatOrderDate,
  formatPrice,
  OPERATOR_STATUS_OPTIONS,
  STATUS_LABELS,
  type AdminDashboardSummary,
  type Category,
  type MenuItem,
  type ModifiersCatalog,
  type OrderLine,
} from '../lib/orders';
import { apiFetch } from '../lib/tg';

interface OperatorOrder {
  id: number;
  status: string;
  total_price: string | number;
  subtotal_price?: string | number;
  delivery_price?: string | number;
  fulfillment_type?: 'delivery' | 'pickup';
  pickup_point?: string | null;
  delivery_street?: string | null;
  delivery_house?: string | null;
  delivery_apartment?: string | null;
  delivery_comment?: string | null;
  customer_full_name?: string | null;
  customer_phone?: string | null;
  comment: string | null;
  notify_error: string | null;
  created_at: string;
  customer_tg_id: string | number;
  customer_first_name: string;
  customer_last_name: string | null;
  customer_username: string | null;
  items: OrderLine[];
}

type OrderFilter =
  | 'active'
  | 'all'
  | 'new'
  | 'accepted'
  | 'cooking'
  | 'ready'
  | 'delivering'
  | 'completed_all'
  | 'cancelled';

type ModifierTab = 'size' | 'addon' | 'sauce' | 'exclusion';

export function OperatorPage() {
  const navigate = useNavigate();
  useBackButton(() => navigate('/'));

  const { user, authLoading, cartCount, favoriteIds, refreshMenu } = useAppState();

  const [tab, setTab] = useState<'orders' | 'menu' | 'modifiers'>('orders');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('active');
  const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);

  const [orders, setOrders] = useState<OperatorOrder[]>([]);
  const [summary, setSummary] = useState<AdminDashboardSummary>({
    newCount: 0,
    inProgressCount: 0,
    completedCount: 0,
    cancelledCount: 0,
    todayOrdersCount: 0,
    todayRevenue: 0,
  });
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [adminModifiers, setAdminModifiers] = useState<ModifiersCatalog>({
    sizes: [],
    addons: [],
    sauces: [],
    exclusions: [],
  });
  const [menuError, setMenuError] = useState<string | null>(null);
  const [savingMenu, setSavingMenu] = useState(false);

  // Category forms
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [editingCatName, setEditingCatName] = useState('');

  // Menu item forms
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemImageUrl, setNewItemImageUrl] = useState('');
  const [newItemCategoryId, setNewItemCategoryId] = useState<string>('');
  const [newItemCustomizable, setNewItemCustomizable] = useState(true);

  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editCustomizable, setEditCustomizable] = useState(true);

  // Modifiers state
  const [modifierTab, setModifierTab] = useState<ModifierTab>('size');
  const [newModName, setNewModName] = useState('');
  const [newModPrice, setNewModPrice] = useState('0');
  const [editingModKey, setEditingModKey] = useState<string | null>(null);
  const [editModName, setEditModName] = useState('');
  const [editModPrice, setEditModPrice] = useState('0');

  const loadOrders = useCallback(async () => {
    try {
      const data = await apiFetch<{
        orders: OperatorOrder[];
        summary?: AdminDashboardSummary;
      }>('/api/orders');
      setOrders(data.orders ?? []);
      if (data.summary) setSummary(data.summary);
      setOrdersError(null);
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : 'Не удалось загрузить заказы');
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  const loadMenu = useCallback(async () => {
    try {
      const data = await apiFetch<{
        categories: Category[];
        items: MenuItem[];
        modifiers: ModifiersCatalog;
      }>('/api/menu?all=1');
      setCategories(data.categories ?? []);
      setMenuItems(data.items ?? []);
      if (data.modifiers) setAdminModifiers(data.modifiers);
      setMenuError(null);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось загрузить меню');
    }
  }, []);

  useEffect(() => {
    if (!user?.isAdmin) return;
    let active = true;

    const fetchOrders = () => {
      apiFetch<{ orders: OperatorOrder[]; summary?: AdminDashboardSummary }>('/api/orders')
        .then((data) => {
          if (!active) return;
          setOrders(data.orders ?? []);
          if (data.summary) setSummary(data.summary);
          setOrdersError(null);
        })
        .catch((err) => {
          if (active) {
            setOrdersError(err instanceof Error ? err.message : 'Не удалось загрузить заказы');
          }
        })
        .finally(() => {
          if (active) setOrdersLoading(false);
        });
    };

    fetchOrders();
    apiFetch<{ categories: Category[]; items: MenuItem[]; modifiers: ModifiersCatalog }>(
      '/api/menu?all=1'
    )
      .then((data) => {
        if (!active) return;
        setCategories(data.categories ?? []);
        setMenuItems(data.items ?? []);
        if (data.modifiers) setAdminModifiers(data.modifiers);
        setMenuError(null);
      })
      .catch((err) => {
        if (active) {
          setMenuError(err instanceof Error ? err.message : 'Не удалось загрузить меню');
        }
      });

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchOrders();
      }
    }, 7000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [user?.isAdmin]);

  async function handleStatusChange(orderId: number, status: string) {
    setUpdatingOrderId(orderId);
    try {
      await apiFetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadOrders();
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : 'Не удалось обновить статус');
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    const name = newCategoryName.trim();
    if (!name || savingMenu) return;
    setSavingMenu(true);
    setMenuError(null);
    try {
      await apiFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name, sort_order: categories.length + 1 }),
      });
      setNewCategoryName('');
      await Promise.all([loadMenu(), refreshMenu()]);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось создать категорию');
    } finally {
      setSavingMenu(false);
    }
  }

  async function handleSaveCategory(categoryId: number) {
    const name = editingCatName.trim();
    if (!name || savingMenu) return;
    setSavingMenu(true);
    setMenuError(null);
    try {
      await apiFetch(`/api/admin/categories/${categoryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      });
      setEditingCatId(null);
      await Promise.all([loadMenu(), refreshMenu()]);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось обновить категорию');
    } finally {
      setSavingMenu(false);
    }
  }

  async function handleDeleteCategory(categoryId: number) {
    if (savingMenu) return;
    setSavingMenu(true);
    setMenuError(null);
    try {
      await apiFetch(`/api/admin/categories/${categoryId}`, { method: 'DELETE' });
      await Promise.all([loadMenu(), refreshMenu()]);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось удалить категорию');
    } finally {
      setSavingMenu(false);
    }
  }

  async function handleAddItem(e: FormEvent) {
    e.preventDefault();
    const title = newItemTitle.trim();
    const price = Number(newItemPrice);
    if (!title || !Number.isFinite(price) || price <= 0 || savingMenu) return;

    setSavingMenu(true);
    setMenuError(null);
    try {
      await apiFetch('/api/admin/menu', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description: newItemDesc.trim(),
          price,
          image_url: newItemImageUrl.trim() || null,
          category_id: newItemCategoryId ? Number(newItemCategoryId) : null,
          is_customizable: newItemCustomizable,
          sort_order: menuItems.length + 1,
        }),
      });
      setNewItemTitle('');
      setNewItemDesc('');
      setNewItemPrice('');
      setNewItemImageUrl('');
      await Promise.all([loadMenu(), refreshMenu()]);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось добавить блюдо');
    } finally {
      setSavingMenu(false);
    }
  }

  function startEditItem(item: MenuItem) {
    setEditingItemId(item.id);
    setEditTitle(item.title);
    setEditDesc(item.description ?? '');
    setEditPrice(String(Number(item.price)));
    setEditImageUrl(item.image_url ?? '');
    setEditCategoryId(item.category_id ? String(item.category_id) : '');
    setEditCustomizable(item.is_customizable !== false);
  }

  async function handleSaveItem(itemId: number) {
    if (savingMenu) return;
    setSavingMenu(true);
    setMenuError(null);
    try {
      await apiFetch(`/api/admin/menu/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim(),
          description: editDesc.trim(),
          price: Number(editPrice),
          image_url: editImageUrl.trim() || null,
          category_id: editCategoryId ? Number(editCategoryId) : null,
          is_customizable: editCustomizable,
        }),
      });
      setEditingItemId(null);
      await Promise.all([loadMenu(), refreshMenu()]);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось сохранить блюдо');
    } finally {
      setSavingMenu(false);
    }
  }

  async function handleToggleAvailable(item: MenuItem) {
    setSavingMenu(true);
    setMenuError(null);
    try {
      await apiFetch(`/api/admin/menu/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_available: !item.is_available }),
      });
      await Promise.all([loadMenu(), refreshMenu()]);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось обновить блюдо');
    } finally {
      setSavingMenu(false);
    }
  }

  async function handleDeleteItem(itemId: number) {
    setSavingMenu(true);
    setMenuError(null);
    try {
      await apiFetch(`/api/admin/menu/${itemId}`, { method: 'DELETE' });
      await Promise.all([loadMenu(), refreshMenu()]);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось удалить блюдо');
    } finally {
      setSavingMenu(false);
    }
  }

  async function handleAddModifier(e: FormEvent) {
    e.preventDefault();
    const name = newModName.trim();
    if (!name || savingMenu) return;
    setSavingMenu(true);
    setMenuError(null);
    try {
      const numericPrice = Number(newModPrice || 0);
      await apiFetch('/api/admin/modifiers', {
        method: 'POST',
        body: JSON.stringify({
          type: modifierTab,
          name,
          price: numericPrice,
          price_delta: numericPrice,
        }),
      });
      setNewModName('');
      setNewModPrice('0');
      await Promise.all([loadMenu(), refreshMenu()]);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось добавить параметр');
    } finally {
      setSavingMenu(false);
    }
  }

  async function handleToggleModifierAvailable(
    type: ModifierTab,
    id: number,
    currentAvailable: boolean
  ) {
    setSavingMenu(true);
    setMenuError(null);
    try {
      await apiFetch('/api/admin/modifiers', {
        method: 'PATCH',
        body: JSON.stringify({ type, id, is_available: !currentAvailable }),
      });
      await Promise.all([loadMenu(), refreshMenu()]);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось обновить параметр');
    } finally {
      setSavingMenu(false);
    }
  }

  async function handleSaveModifier(type: ModifierTab, id: number) {
    if (savingMenu) return;
    setSavingMenu(true);
    setMenuError(null);
    try {
      const numericPrice = Number(editModPrice || 0);
      await apiFetch('/api/admin/modifiers', {
        method: 'PATCH',
        body: JSON.stringify({
          type,
          id,
          name: editModName.trim(),
          price: numericPrice,
          price_delta: numericPrice,
        }),
      });
      setEditingModKey(null);
      await Promise.all([loadMenu(), refreshMenu()]);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось обновить параметр');
    } finally {
      setSavingMenu(false);
    }
  }

  async function handleDeleteModifier(type: ModifierTab, id: number) {
    setSavingMenu(true);
    setMenuError(null);
    try {
      await apiFetch(`/api/admin/modifiers?type=${type}&id=${id}`, {
        method: 'DELETE',
      });
      await Promise.all([loadMenu(), refreshMenu()]);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось удалить параметр');
    } finally {
      setSavingMenu(false);
    }
  }

  if (authLoading) {
    return (
      <div className="app-shell">
        <div className="app-container">
          <div className="skeleton" style={{ height: 120 }} />
        </div>
      </div>
    );
  }

  if (!user?.isAdmin) {
    return (
      <div className="app-shell">
        <div className="app-container">
          <div className="card" style={{ textAlign: 'center', padding: 28 }}>
            <h2 style={{ marginTop: 0 }}>Нет доступа</h2>
            <p style={{ color: 'var(--hint)', fontSize: 13 }}>
              Этот раздел доступен только администратору / оператору.
            </p>
            <button type="button" className="btn" onClick={() => navigate('/')}>
              Вернуться в меню
            </button>
          </div>
        </div>
        <BottomNav user={user} cartCount={cartCount} favoritesCount={favoriteIds.size} />
      </div>
    );
  }

  const displayedOrders = orders.filter((o) => {
    if (orderFilter === 'all') return true;
    if (orderFilter === 'active') return !CLOSED_STATUSES.has(o.status);
    if (orderFilter === 'completed_all') return o.status === 'done' || o.status === 'completed';
    return o.status === orderFilter;
  });

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  const currentModList =
    modifierTab === 'size'
      ? adminModifiers.sizes
      : modifierTab === 'addon'
        ? adminModifiers.addons
        : modifierTab === 'sauce'
          ? adminModifiers.sauces
          : adminModifiers.exclusions;

  return (
    <div className="app-shell">
      <div className="app-container">
        <header className="page-header">
          <div>
            <h1 className="page-title">Панель управления</h1>
            <div className="page-subtitle">Оператор SHAWWERMA</div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => (tab === 'orders' ? void loadOrders() : void loadMenu())}
          >
            Обновить
          </button>
        </header>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-card__label">Новые</div>
            <div className="stat-card__value" style={{ color: 'var(--accent)' }}>
              {summary.newCount}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-card__label">В работе</div>
            <div className="stat-card__value">{summary.inProgressCount}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card__label">Завершённые</div>
            <div className="stat-card__value">{summary.completedCount}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card__label">Выручка сегодня ({summary.todayOrdersCount})</div>
            <div className="stat-card__value" style={{ color: 'var(--success)' }}>
              {formatPrice(summary.todayRevenue)}
            </div>
          </div>
        </div>

        <div className="tabs-row">
          <button
            type="button"
            className={`tab-pill ${tab === 'orders' ? 'active' : ''}`}
            onClick={() => setTab('orders')}
          >
            Заказы ({summary.newCount + summary.inProgressCount})
          </button>
          <button
            type="button"
            className={`tab-pill ${tab === 'menu' ? 'active' : ''}`}
            onClick={() => setTab('menu')}
          >
            Меню и категории
          </button>
          <button
            type="button"
            className={`tab-pill ${tab === 'modifiers' ? 'active' : ''}`}
            onClick={() => setTab('modifiers')}
          >
            Размеры и соусы
          </button>
        </div>

        {tab === 'orders' && (
          <>
            <div className="tabs-row">
              {(
                [
                  ['active', 'Активные'],
                  ['new', 'Новые'],
                  ['accepted', 'Принятые'],
                  ['cooking', 'Готовятся'],
                  ['ready', 'Готовы'],
                  ['delivering', 'У курьера'],
                  ['completed_all', 'Выполненные'],
                  ['cancelled', 'Отменённые'],
                  ['all', 'Все'],
                ] as Array<[OrderFilter, string]>
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  className={`tab-pill ${orderFilter === val ? 'active' : ''}`}
                  onClick={() => setOrderFilter(val)}
                >
                  {label}
                </button>
              ))}
            </div>

            {ordersLoading && <div className="skeleton" style={{ height: 140 }} />}
            {ordersError && <div className="error-banner">{ordersError}</div>}

            {!ordersLoading && displayedOrders.length === 0 && (
              <div className="card" style={{ textAlign: 'center', color: 'var(--hint)', padding: 24 }}>
                Нет заказов по выбранному фильтру
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {displayedOrders.map((order) => {
                const isClosed = CLOSED_STATUSES.has(order.status);
                const isExpanded = expandedOrderId === order.id;
                const customerName =
                  order.customer_full_name ||
                  [order.customer_first_name, order.customer_last_name].filter(Boolean).join(' ');
                const badgeClass =
                  order.status === 'cancelled'
                    ? 'status-badge--danger'
                    : isClosed
                      ? 'status-badge--success'
                      : 'status-badge--active';

                return (
                  <div key={order.id} className="card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: 16 }}>#{order.id}</strong>
                        <span className={`status-badge ${badgeClass}`}>
                          {STATUS_LABELS[order.status] ?? order.status}
                        </span>
                      </div>
                      <strong style={{ fontSize: 16 }}>{formatPrice(order.total_price)}</strong>
                    </div>

                    <div style={{ fontSize: 13, marginTop: 8 }}>
                      <strong>{customerName}</strong>
                      {order.customer_username && (
                        <span style={{ color: 'var(--hint)' }}> (@{order.customer_username})</span>
                      )}
                      {' · '}
                      <span style={{ color: 'var(--hint)' }}>{formatOrderDate(order.created_at)}</span>
                    </div>

                    {order.customer_phone && (
                      <div style={{ fontSize: 13, marginTop: 4 }}>
                        Тел:{' '}
                        <a
                          href={`tel:${order.customer_phone}`}
                          style={{ color: 'var(--accent)', textDecoration: 'none', fontWeight: 600 }}
                        >
                          {order.customer_phone}
                        </a>
                      </div>
                    )}

                    <div style={{ fontSize: 12.5, color: 'var(--hint)', marginTop: 4 }}>
                      {order.fulfillment_type === 'pickup' ? (
                        <>Самовывоз: {order.pickup_point || 'Не указан'}</>
                      ) : (
                        <>
                          Доставка:{' '}
                          {order.delivery_street
                            ? `${order.delivery_street}, д. ${order.delivery_house}${
                                order.delivery_apartment ? `, ${order.delivery_apartment}` : ''
                              }`
                            : 'Не указан'}
                        </>
                      )}
                    </div>

                    {Array.isArray(order.items) && order.items.length > 0 && (
                      <div
                        style={{
                          borderTop: '1px solid var(--border)',
                          marginTop: 10,
                          paddingTop: 8,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          fontSize: 13,
                        }}
                      >
                        {order.items.map((line, idx) => (
                          <div key={`${line.menu_item_id}-${idx}`}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                              <span style={{ fontWeight: 600 }}>
                                {line.title} × {line.quantity}
                              </span>
                              <span>{formatPrice(Number(line.unit_price) * line.quantity)}</span>
                            </div>
                            {line.config_summary && (
                              <div style={{ fontSize: 11.5, color: 'var(--hint)', marginTop: 1 }}>
                                {line.config_summary}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ paddingLeft: 0 }}
                        onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                      >
                        {isExpanded ? 'Скрыть детали ▲' : 'Детали заказа ▼'}
                      </button>
                    </div>

                    {isExpanded && (
                      <div
                        style={{
                          padding: 10,
                          borderRadius: 10,
                          background: 'var(--bg)',
                          border: '1px solid var(--border)',
                          fontSize: 12.5,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                          marginTop: 4,
                        }}
                      >
                        <div>Telegram ID: {String(order.customer_tg_id)}</div>
                        {order.delivery_comment && <div>Курьеру: {order.delivery_comment}</div>}
                        {order.comment && <div>Комментарий к заказу: {order.comment}</div>}
                        <div>
                          Товары: {formatPrice(order.subtotal_price ?? order.total_price)} · Доставка:{' '}
                          {formatPrice(order.delivery_price ?? 0)}
                        </div>
                      </div>
                    )}

                    {order.notify_error && (
                      <div style={{ fontSize: 12, color: '#fca5a5', marginTop: 8 }}>
                        Ошибка уведомления в Telegram: {order.notify_error}
                      </div>
                    )}

                    {!isClosed && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                        {OPERATOR_STATUS_OPTIONS.filter((opt) => opt.value !== order.status).map(
                          (opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              className={`btn btn-sm ${
                                opt.value === 'cancelled' ? 'btn-danger' : 'btn-secondary'
                              }`}
                              disabled={updatingOrderId === order.id}
                              onClick={() => void handleStatusChange(order.id, opt.value)}
                            >
                              {opt.label}
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === 'menu' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {menuError && <div className="error-banner">{menuError}</div>}

            <div className="card">
              <div className="section-label">Категории</div>
              <form onSubmit={(e) => void handleAddCategory(e)} style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <input
                  type="text"
                  className="input"
                  placeholder="Новая категория"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                />
                <button type="submit" className="btn btn-sm" disabled={savingMenu}>
                  Добавить
                </button>
              </form>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      padding: '8px 0',
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    {editingCatId === cat.id ? (
                      <>
                        <input
                          type="text"
                          className="input"
                          value={editingCatName}
                          onChange={(e) => setEditingCatName(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={savingMenu}
                          onClick={() => void handleSaveCategory(cat.id)}
                        >
                          Сохранить
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setEditingCatId(null)}
                        >
                          Отмена
                        </button>
                      </>
                    ) : (
                      <>
                        <span style={{ fontWeight: 600 }}>{cat.name}</span>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setEditingCatId(cat.id);
                              setEditingCatName(cat.name);
                            }}
                          >
                            Изм.
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={savingMenu}
                            onClick={() => void handleDeleteCategory(cat.id)}
                          >
                            Удалить
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="section-label">Добавить позицию меню</div>
              <form onSubmit={(e) => void handleAddItem(e)} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input
                  type="text"
                  className="input"
                  placeholder="Название блюда"
                  value={newItemTitle}
                  onChange={(e) => setNewItemTitle(e.target.value)}
                />
                <input
                  type="text"
                  className="input"
                  placeholder="Описание"
                  value={newItemDesc}
                  onChange={(e) => setNewItemDesc(e.target.value)}
                />
                <input
                  type="url"
                  className="input"
                  placeholder="Ссылка на фото (https://...)"
                  value={newItemImageUrl}
                  onChange={(e) => setNewItemImageUrl(e.target.value)}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <input
                    type="number"
                    className="input"
                    placeholder="Цена, руб."
                    value={newItemPrice}
                    onChange={(e) => setNewItemPrice(e.target.value)}
                  />
                  <select
                    className="select"
                    value={newItemCategoryId}
                    onChange={(e) => setNewItemCategoryId(e.target.value)}
                  >
                    <option value="">Без категории</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--hint)' }}>
                  <input
                    type="checkbox"
                    checked={newItemCustomizable}
                    onChange={(e) => setNewItemCustomizable(e.target.checked)}
                  />
                  Включить конструктор (размеры, соусы, добавки)
                </label>
                <button type="submit" className="btn" disabled={savingMenu}>
                  Создать блюдо
                </button>
              </form>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {menuItems.map((item) => {
                const isEditing = editingItemId === item.id;
                return (
                  <div key={item.id} className="card">
                    {isEditing ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <input
                          type="text"
                          className="input"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="Название"
                        />
                        <input
                          type="text"
                          className="input"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          placeholder="Описание"
                        />
                        <input
                          type="url"
                          className="input"
                          value={editImageUrl}
                          onChange={(e) => setEditImageUrl(e.target.value)}
                          placeholder="https://..."
                        />
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                          <input
                            type="number"
                            className="input"
                            value={editPrice}
                            onChange={(e) => setEditPrice(e.target.value)}
                          />
                          <select
                            className="select"
                            value={editCategoryId}
                            onChange={(e) => setEditCategoryId(e.target.value)}
                          >
                            <option value="">Без категории</option>
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--hint)' }}>
                          <input
                            type="checkbox"
                            checked={editCustomizable}
                            onChange={(e) => setEditCustomizable(e.target.checked)}
                          />
                          Конструктор шаурмы
                        </label>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={savingMenu}
                            onClick={() => void handleSaveItem(item.id)}
                          >
                            Сохранить
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setEditingItemId(null)}
                          >
                            Отмена
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                          <FoodImage src={item.image_url} alt={item.title} width={56} height={56} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 700 }}>
                              {item.title}{' '}
                              {!item.is_available && (
                                <span style={{ color: 'var(--danger)', fontSize: 12 }}>(скрыто)</span>
                              )}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--hint)', marginTop: 2 }}>
                              {item.category_id
                                ? categoryNameById.get(item.category_id) ?? 'Без категории'
                                : 'Без категории'}{' '}
                              · {formatPrice(item.price)}
                            </div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => startEditItem(item)}
                          >
                            Редактировать
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={savingMenu}
                            onClick={() => void handleToggleAvailable(item)}
                          >
                            {item.is_available ? 'Скрыть' : 'В продажу'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={savingMenu}
                            onClick={() => void handleDeleteItem(item.id)}
                          >
                            Удалить
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'modifiers' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {menuError && <div className="error-banner">{menuError}</div>}

            <div className="tabs-row">
              {(
                [
                  ['size', 'Размеры'],
                  ['addon', 'Добавки'],
                  ['sauce', 'Соусы'],
                  ['exclusion', 'Исключения'],
                ] as Array<[ModifierTab, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`tab-pill ${modifierTab === key ? 'active' : ''}`}
                  onClick={() => {
                    setModifierTab(key);
                    setEditingModKey(null);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="card">
              <div className="section-label">Добавить опцию</div>
              <form onSubmit={(e) => void handleAddModifier(e)} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="input"
                  style={{ flex: '2 1 160px' }}
                  placeholder="Название"
                  value={newModName}
                  onChange={(e) => setNewModName(e.target.value)}
                />
                {modifierTab !== 'exclusion' && (
                  <input
                    type="number"
                    className="input"
                    style={{ flex: '1 1 90px' }}
                    placeholder={modifierTab === 'size' ? 'Дельта, руб.' : 'Цена, руб.'}
                    value={newModPrice}
                    onChange={(e) => setNewModPrice(e.target.value)}
                  />
                )}
                <button type="submit" className="btn btn-sm" disabled={savingMenu}>
                  Добавить
                </button>
              </form>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {currentModList.map((mod) => {
                const modKey = `${modifierTab}:${mod.id}`;
                const isEditing = editingModKey === modKey;
                const priceValue: number =
                  'price_delta' in mod
                    ? Number(mod.price_delta)
                    : 'price' in mod
                      ? Number(mod.price)
                      : 0;

                return (
                  <div key={modKey} className="card" style={{ padding: 12 }}>
                    {isEditing ? (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <input
                          type="text"
                          className="input"
                          style={{ flex: '2 1 150px' }}
                          value={editModName}
                          onChange={(e) => setEditModName(e.target.value)}
                        />
                        {modifierTab !== 'exclusion' && (
                          <input
                            type="number"
                            className="input"
                            style={{ flex: '1 1 90px' }}
                            value={editModPrice}
                            onChange={(e) => setEditModPrice(e.target.value)}
                          />
                        )}
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={savingMenu}
                          onClick={() => void handleSaveModifier(modifierTab, mod.id)}
                        >
                          Сохранить
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setEditingModKey(null)}
                        >
                          Отмена
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 14 }}>
                            {mod.name}{' '}
                            {!mod.is_available && (
                              <span style={{ color: 'var(--danger)', fontSize: 12 }}>(выкл)</span>
                            )}
                          </div>
                          {modifierTab !== 'exclusion' && (
                            <div style={{ fontSize: 12, color: 'var(--hint)', marginTop: 2 }}>
                              {modifierTab === 'size'
                                ? formatDeltaPrice(priceValue)
                                : priceValue === 0
                                  ? 'Бесплатно'
                                  : formatPrice(priceValue)}
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setEditingModKey(modKey);
                              setEditModName(mod.name);
                              setEditModPrice(String(priceValue));
                            }}
                          >
                            Изм.
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={savingMenu}
                            onClick={() =>
                              void handleToggleModifierAvailable(modifierTab, mod.id, mod.is_available)
                            }
                          >
                            {mod.is_available ? 'Выкл' : 'Вкл'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={savingMenu}
                            onClick={() => void handleDeleteModifier(modifierTab, mod.id)}
                          >
                            Удалить
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <BottomNav user={user} cartCount={cartCount} favoritesCount={favoriteIds.size} />
    </div>
  );
}
