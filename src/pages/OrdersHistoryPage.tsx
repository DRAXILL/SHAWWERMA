import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { useBackButton } from '../components/useBackButton';
import { useAppState } from '../context/useAppState';
import {
  CLOSED_STATUSES,
  formatOrderDate,
  formatPrice,
  STATUS_LABELS,
  type OrderSummary,
} from '../lib/orders';
import { apiFetch } from '../lib/tg';

export function OrdersHistoryPage() {
  const navigate = useNavigate();
  useBackButton(() => navigate('/'));

  const { user, cartCount, favoriteIds } = useAppState();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    apiFetch<{ orders: OrderSummary[] }>('/api/orders/history')
      .then((data) => {
        if (!active) return;
        setOrders(data.orders ?? []);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Не удалось загрузить историю заказов');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="app-shell">
      <div className="app-container">
        <header className="page-header">
          <div>
            <h1 className="page-title">Мои заказы</h1>
            <div className="page-subtitle">История и текущие статусы</div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/profile')}>
            Профиль
          </button>
        </header>

        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[1, 2].map((n) => (
              <div key={n} className="skeleton" style={{ height: 100 }} />
            ))}
          </div>
        )}

        {error && <div className="error-banner">{error}</div>}

        {!loading && !error && orders.length === 0 && (
          <div className="card" style={{ textAlign: 'center', padding: 28 }}>
            <div style={{ fontSize: 16, fontWeight: 700 }}>У тебя пока нет заказов</div>
            <div style={{ fontSize: 13, color: 'var(--hint)', marginTop: 6 }}>
              Оформи первый заказ в меню — и здесь появится его статус.
            </div>
            <button type="button" className="btn" style={{ marginTop: 14 }} onClick={() => navigate('/')}>
              Открыть меню
            </button>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {orders.map((order) => {
            const isClosed = CLOSED_STATUSES.has(order.status);
            const badgeClass =
              order.status === 'cancelled'
                ? 'status-badge--danger'
                : isClosed
                  ? 'status-badge--success'
                  : 'status-badge--active';

            return (
              <button
                key={order.id}
                type="button"
                className="card card-interactive"
                onClick={() => navigate(`/orders/${order.id}`)}
                style={{ textAlign: 'left', width: '100%' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontWeight: 800, fontSize: 16 }}>Заказ #{order.id}</span>
                  <span style={{ fontWeight: 800, fontSize: 16 }}>{formatPrice(order.total_price)}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                  <span className={`status-badge ${badgeClass}`}>
                    {STATUS_LABELS[order.status] ?? order.status}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--hint)' }}>
                    {order.fulfillment_type === 'pickup' ? 'Самовывоз' : 'Доставка'} · {order.items_count} шт.
                  </span>
                </div>

                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8 }}>
                  {formatOrderDate(order.created_at)}
                  {order.comment ? ` · ${order.comment}` : ''}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <BottomNav user={user} cartCount={cartCount} favoritesCount={favoriteIds.size} />
    </div>
  );
}
