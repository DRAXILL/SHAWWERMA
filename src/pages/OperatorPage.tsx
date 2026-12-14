import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBackButton } from '../components/useBackButton';
import {
  CLOSED_STATUSES,
  formatOrderDate,
  formatPrice,
  OPERATOR_STATUS_OPTIONS,
  STATUS_LABELS,
  type AuthUser,
  type Category,
  type MenuItem,
  type OrderLine,
} from '../lib/orders';
import { apiFetch } from '../lib/tg';

interface OperatorOrder {
  id: number;
  status: string;
  total_price: string | number;
  comment: string | null;
  notify_error: string | null;
  created_at: string;
  customer_tg_id: string | number;
  customer_first_name: string;
  customer_last_name: string | null;
  customer_username: string | null;
  items: OrderLine[];
}

interface OperatorPageProps {
  user: AuthUser | null;
  authLoading: boolean;
}

export function OperatorPage({ user, authLoading }: OperatorPageProps) {
  const navigate = useNavigate();
  useBackButton(() => navigate('/'));

  const [tab, setTab] = useState<'orders' | 'menu'>('orders');
  const [orderFilter, setOrderFilter] = useState<'active' | 'all'>('active');

  const [orders, setOrders] = useState<OperatorOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [menuError, setMenuError] = useState<string | null>(null);

  const [newCategoryName, setNewCategoryName] = useState('');
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemCategoryId, setNewItemCategoryId] = useState<string>('');
  const [savingMenu, setSavingMenu] = useState(false);

  const loadOrders = useCallback(async () => {
    try {
      const data = await apiFetch<{ orders: OperatorOrder[] }>('/api/orders');
      setOrders(data.orders ?? []);
      setOrdersError(null);
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : 'Не удалось загрузить заказы');
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  const loadMenu = useCallback(async () => {
    try {
      const data = await apiFetch<{ categories: Category[]; items: MenuItem[] }>('/api/menu?all=1');
      setCategories(data.categories ?? []);
      setMenuItems(data.items ?? []);
      setMenuError(null);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось загрузить меню');
    }
  }, []);

  useEffect(() => {
    if (!user?.isAdmin) return;
    let active = true;

    apiFetch<{ orders: OperatorOrder[] }>('/api/orders')
      .then((data) => {
        if (!active) return;
        setOrders(data.orders ?? []);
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

    apiFetch<{ categories: Category[]; items: MenuItem[] }>('/api/menu?all=1')
      .then((data) => {
        if (!active) return;
        setCategories(data.categories ?? []);
        setMenuItems(data.items ?? []);
        setMenuError(null);
      })
      .catch((err) => {
        if (active) {
          setMenuError(err instanceof Error ? err.message : 'Не удалось загрузить меню');
        }
      });

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadOrders();
      }
    }, 7000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [user?.isAdmin, loadOrders]);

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
    try {
      await apiFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name, sort_order: categories.length + 1 }),
      });
      setNewCategoryName('');
      await loadMenu();
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось создать категорию');
    } finally {
      setSavingMenu(false);
    }
  }

  async function handleDeleteCategory(categoryId: number) {
    if (savingMenu) return;
    setSavingMenu(true);
    try {
      await apiFetch(`/api/admin/categories/${categoryId}`, { method: 'DELETE' });
      await loadMenu();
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
    try {
      await apiFetch('/api/admin/menu', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description: newItemDesc.trim(),
          price,
          category_id: newItemCategoryId ? Number(newItemCategoryId) : null,
          sort_order: menuItems.length + 1,
        }),
      });
      setNewItemTitle('');
      setNewItemDesc('');
      setNewItemPrice('');
      await loadMenu();
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось добавить блюдо');
    } finally {
      setSavingMenu(false);
    }
  }

  async function handleToggleAvailable(item: MenuItem) {
    setSavingMenu(true);
    try {
      await apiFetch(`/api/admin/menu/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_available: !item.is_available }),
      });
      await loadMenu();
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось обновить блюдо');
    } finally {
      setSavingMenu(false);
    }
  }

  async function handleDeleteItem(itemId: number) {
    setSavingMenu(true);
    try {
      await apiFetch(`/api/admin/menu/${itemId}`, { method: 'DELETE' });
      await loadMenu();
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Не удалось удалить блюдо');
    } finally {
      setSavingMenu(false);
    }
  }

  if (authLoading) {
    return (
      <div className="app-container">
        <div className="card">Проверяем права доступа...</div>
      </div>
    );
  }

  if (!user?.isAdmin) {
    return (
      <div className="app-container">
        <div className="card" style={{ textAlign: 'center' }}>
          <h2 style={{ marginTop: 0 }}>Нет доступа</h2>
          <p style={{ color: 'var(--hint)' }}>Этот экран доступен только оператору.</p>
          <button type="button" className="btn" onClick={() => navigate('/')}>
            Вернуться в меню
          </button>
        </div>
      </div>
    );
  }

  const displayedOrders =
    orderFilter === 'active'
      ? orders.filter((o) => !CLOSED_STATUSES.has(o.status))
      : orders;

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="app-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/')}>
            Меню
          </button>
          <h1 style={{ margin: 0, fontSize: 20 }}>Панель оператора</h1>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => (tab === 'orders' ? void loadOrders() : void loadMenu())}
        >
          Обновить
        </button>
      </div>

      <div className="tabs-row">
        <button
          type="button"
          className={`tab-pill ${tab === 'orders' ? 'active' : ''}`}
          onClick={() => setTab('orders')}
        >
          Заказы ({orders.filter((o) => !CLOSED_STATUSES.has(o.status)).length})
        </button>
        <button
          type="button"
          className={`tab-pill ${tab === 'menu' ? 'active' : ''}`}
          onClick={() => setTab('menu')}
        >
          Меню и категории
        </button>
      </div>

      {tab === 'orders' && (
        <>
          <div className="tabs-row">
            <button
              type="button"
              className={`tab-pill ${orderFilter === 'active' ? 'active' : ''}`}
              onClick={() => setOrderFilter('active')}
            >
              Активные
            </button>
            <button
              type="button"
              className={`tab-pill ${orderFilter === 'all' ? 'active' : ''}`}
              onClick={() => setOrderFilter('all')}
            >
              Все заказы
            </button>
          </div>

          {ordersLoading && <div className="card">Загружаем заказы...</div>}
          {ordersError && <p style={{ color: '#dc2626' }}>{ordersError}</p>}

          {!ordersLoading && displayedOrders.length === 0 && (
            <div className="card" style={{ textAlign: 'center', color: 'var(--hint)' }}>
              Нет заказов в выбранной вкладке
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {displayedOrders.map((order) => {
              const isClosed = CLOSED_STATUSES.has(order.status);
              const customerLabel = [
                order.customer_first_name,
                order.customer_last_name,
                order.customer_username ? `@${order.customer_username}` : null,
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <div key={order.id} className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>Заказ #{order.id}</strong>
                    <strong>{formatPrice(order.total_price)}</strong>
                  </div>

                  <div style={{ fontSize: 13, color: 'var(--hint)', marginTop: 4 }}>
                    {customerLabel} · {formatOrderDate(order.created_at)}
                  </div>

                  <div style={{ fontSize: 14, fontWeight: 700, marginTop: 6 }}>
                    Статус: {STATUS_LABELS[order.status] ?? order.status}
                  </div>

                  {order.comment && (
                    <div style={{ fontSize: 13, marginTop: 6 }}>
                      Комментарий: {order.comment}
                    </div>
                  )}

                  {Array.isArray(order.items) && order.items.length > 0 && (
                    <div
                      style={{
                        borderTop: '1px solid var(--border)',
                        marginTop: 8,
                        paddingTop: 8,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                        fontSize: 13,
                      }}
                    >
                      {order.items.map((line, idx) => (
                        <div key={`${line.menu_item_id}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>
                            {line.title} × {line.quantity}
                          </span>
                          <span>{formatPrice(Number(line.unit_price) * line.quantity)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {order.notify_error && (
                    <div style={{ fontSize: 12, color: '#dc2626', marginTop: 8 }}>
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
          {menuError && <p style={{ color: '#dc2626', margin: 0 }}>{menuError}</p>}

          <div className="card">
            <div style={{ fontWeight: 700, marginBottom: 10 }}>Категории</div>
            <form onSubmit={handleAddCategory} style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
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
                    padding: '6px 0',
                    borderTop: '1px solid var(--border)',
                  }}
                >
                  <span>{cat.name}</span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={savingMenu}
                    onClick={() => void handleDeleteCategory(cat.id)}
                  >
                    Удалить
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div style={{ fontWeight: 700, marginBottom: 10 }}>Добавить блюдо</div>
            <form onSubmit={handleAddItem} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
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
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="number"
                  className="input"
                  placeholder="Цена"
                  value={newItemPrice}
                  onChange={(e) => setNewItemPrice(e.target.value)}
                />
                <select
                  className="input"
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
              <button type="submit" className="btn" disabled={savingMenu}>
                Создать блюдо
              </button>
            </form>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {menuItems.map((item) => (
              <div key={item.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {item.title} {!item.is_available && '(скрыто)'}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--hint)', marginTop: 2 }}>
                      {item.category_id
                        ? categoryNameById.get(item.category_id) ?? 'Без категории'
                        : 'Без категории'}{' '}
                      · {formatPrice(item.price)}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={savingMenu}
                    onClick={() => void handleToggleAvailable(item)}
                  >
                    {item.is_available ? 'Скрыть' : 'Показать'}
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
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
