import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/tg';

interface OrderSummary {
  id: number;
  status: string;
  total_price: string | number;
  comment: string | null;
  created_at: string;
  items_count: number;
}

const STATUS_LABELS: Record<string, string> = {
  new: 'Принят, ожидает приготовления',
  cooking: 'Готовим на гриле',
  ready: 'Готов к выдаче',
  completed: 'Выдан',
  cancelled: 'Отменён',
};

function formatOrderDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function OrdersHistoryPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);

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
    <div className="app-container">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <button type="button" className="btn btn-secondary" onClick={() => navigate('/')}>
          В меню
        </button>
        <h1 style={{ margin: 0, fontSize: 22 }}>Мои заказы</h1>
      </div>

      {loading && <div className="card">Загружаем заказы...</div>}
      {error && <p style={{ color: '#dc2626' }}>{error}</p>}

      {!loading && !error && orders.length === 0 && (
        <div className="card" style={{ textAlign: 'center' }}>
          <p style={{ color: 'var(--hint)', marginTop: 0 }}>У тебя пока нет заказов</p>
          <button type="button" className="btn" onClick={() => navigate('/')}>
            Перейти в меню
          </button>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {orders.map((order) => (
          <button
            key={order.id}
            type="button"
            className="card"
            onClick={() => navigate(`/orders/${order.id}`)}
            style={{
              textAlign: 'left',
              cursor: 'pointer',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ fontWeight: 700, fontSize: 16 }}>Заказ #{order.id}</span>
              <span style={{ fontWeight: 700, fontSize: 16 }}>{Number(order.total_price).toFixed(0)}</span>
            </div>

            <div style={{ fontSize: 14, marginTop: 6, fontWeight: 600 }}>
              {STATUS_LABELS[order.status] ?? order.status}
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 12,
                color: 'var(--hint)',
                marginTop: 6,
              }}
            >
              <span>Позиций: {order.items_count}</span>
              <span>{formatOrderDate(order.created_at)}</span>
            </div>

            {order.comment && (
              <div style={{ fontSize: 12, color: 'var(--hint)', marginTop: 6 }}>
                Комментарий: {order.comment}
              </div>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}