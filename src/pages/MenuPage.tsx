import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MainButton } from '../components/MainButton';
import { formatPrice, type AuthUser, type Category, type MenuItem } from '../lib/orders';
import { apiFetch } from '../lib/tg';

export type { MenuItem };

interface MenuPageProps {
  user: AuthUser | null;
  cart: Record<number, number>;
  onChangeQty: (itemId: number, delta: number) => void;
}

export function MenuPage({ user, cart, onChangeQty }: MenuPageProps) {
  const navigate = useNavigate();
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<{ categories?: Category[]; items: MenuItem[] }>('/api/menu')
      .then((data) => {
        if (!active) return;
        setCategories(data.categories ?? []);
        setItems(data.items ?? []);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Ошибка загрузки меню');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const visibleItems =
    selectedCategoryId === 'all'
      ? items
      : items.filter((item) => item.category_id === selectedCategoryId);

  const totalCount = Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  const totalSum = items.reduce(
    (sum, item) => sum + Number(item.price) * (cart[item.id] ?? 0),
    0
  );

  return (
    <div className="app-container">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          marginBottom: 14,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Shawerma</h1>
          {user && (
            <div style={{ fontSize: 12, color: 'var(--hint)' }}>
              {user.firstName}
              {user.isAdmin ? ' · Оператор' : ''}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Link to="/orders" className="btn btn-secondary btn-sm">
            Заказы
          </Link>
          {user?.isAdmin && (
            <Link to="/operator" className="btn btn-secondary btn-sm">
              Оператор
            </Link>
          )}
          <Link to="/cart" className="btn btn-sm">
            Корзина ({totalCount})
          </Link>
        </div>
      </div>

      {categories.length > 0 && (
        <div className="tabs-row">
          <button
            type="button"
            className={`tab-pill ${selectedCategoryId === 'all' ? 'active' : ''}`}
            onClick={() => setSelectedCategoryId('all')}
          >
            Все
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`tab-pill ${selectedCategoryId === cat.id ? 'active' : ''}`}
              onClick={() => setSelectedCategoryId(cat.id)}
            >
              {cat.name}
            </button>
          ))}
        </div>
      )}

      {loading && <p style={{ color: 'var(--hint)' }}>Загружаем меню...</p>}
      {error && <p style={{ color: '#dc2626' }}>{error}</p>}

      {!loading && !error && visibleItems.length === 0 && (
        <div className="card" style={{ textAlign: 'center', color: 'var(--hint)' }}>
          В этой категории пока нет доступных блюд
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {visibleItems.map((item) => {
          const qty = cart[item.id] ?? 0;
          return (
            <div key={item.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{item.title}</div>
                  {item.description && (
                    <div style={{ color: 'var(--hint)', fontSize: 13, marginTop: 4 }}>
                      {item.description}
                    </div>
                  )}
                </div>
                <div style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                  {formatPrice(item.price)}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                  gap: 8,
                  marginTop: 12,
                }}
              >
                {qty > 0 ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onChangeQty(item.id, -1)}
                    >
                      −
                    </button>
                    <span style={{ minWidth: 20, textAlign: 'center', fontWeight: 600 }}>
                      {qty}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onChangeQty(item.id, 1)}
                    >
                      +
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onChangeQty(item.id, 1)}
                  >
                    Добавить
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <MainButton
        text={`Перейти в корзину (${totalCount}) · ${formatPrice(totalSum)}`}
        visible={totalCount > 0}
        onClick={() => navigate('/cart')}
      />
    </div>
  );
}
