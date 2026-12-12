import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/tg';

export interface MenuItem {
  id: number;
  title: string;
  description: string;
  price: string | number;
  image_url: string | null;
}

interface MenuPageProps {
  cart: Record<number, number>;
  onChangeQty: (itemId: number, delta: number) => void;
}

export function MenuPage({ cart, onChangeQty }: MenuPageProps) {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<{ items: MenuItem[] }>('/api/menu')
      .then((data) => {
        if (active) setItems(data.items ?? []);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Ошибка загрузки меню');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const totalCount = Object.values(cart).reduce((sum, qty) => sum + qty, 0);

  return (
    <div className="app-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 style={{ margin: 0, fontSize: 22 }}>Shawerma</h1>
        <Link to="/cart" className="btn" style={{ textDecoration: 'none' }}>
          Корзина ({totalCount})
        </Link>
      </div>

      {loading && <p style={{ color: 'var(--hint)' }}>Загружаем меню...</p>}
      {error && <p style={{ color: '#dc2626' }}>{error}</p>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {items.map((item) => {
          const qty = cart[item.id] ?? 0;
          return (
            <div key={item.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{item.title}</div>
                  <div style={{ color: 'var(--hint)', fontSize: 13, marginTop: 4 }}>{item.description}</div>
                </div>
                <div style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{Number(item.price).toFixed(0)}</div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 12 }}>
                {qty > 0 ? (
                  <>
                    <button type="button" className="btn btn-secondary" onClick={() => onChangeQty(item.id, -1)}>
                      −
                    </button>
                    <span style={{ minWidth: 20, textAlign: 'center', fontWeight: 600 }}>{qty}</span>
                    <button type="button" className="btn" onClick={() => onChangeQty(item.id, 1)}>
                      +
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn" onClick={() => onChangeQty(item.id, 1)}>
                    Добавить
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}   