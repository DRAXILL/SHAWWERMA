import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiFetch } from '../lib/tg';

interface OrderInfo {
  id: number;
  status: string;
  total_price: string | number;
  comment: string | null;
  created_at: string;
}

interface OrderLine {
  menu_item_id: number;
  title: string;
  quantity: number;
  unit_price: string | number;
}

const STATUS_LABELS: Record<string, string> = {
  new: 'Принят, ожидает приготовления',
  cooking: 'Готовим на гриле',
  ready: 'Готов к выдаче',
  completed: 'Выдан',
  cancelled: 'Отменён',
};

export function OrderStatusPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<OrderInfo | null>(null);
  const [items, setItems] = useState<OrderLine[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    if (!id) return;
    try {
      const data = await apiFetch<{ order: OrderInfo; items: OrderLine[] }>(`/api/orders/${id}`);
      setOrder(data.order);
      setItems(data.items ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить заказ');
    }
  }, [id]);

  useEffect(() => {
    loadOrder();

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadOrder();
      }
    }, 5000);

    return () => {
      window.clearInterval(interval);
    };
  }, [loadOrder]);

  return (
    <div className="app-container">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <button type="button" className="btn btn-secondary" onClick={() => navigate('/')}>
          В меню
        </button>
        <h1 style={{ margin: 0, fontSize: 22 }}>Заказ #{id}</h1>
      </div>

      {error && <p style={{ color: '#dc2626' }}>{error}</p>}

      {order && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 13, color: 'var(--hint)' }}>Текущий статус</div>
          <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>
            {STATUS_LABELS[order.status] ?? order.status}
          </div>
          {order.comment && (
            <div style={{ fontSize: 13, color: 'var(--hint)', marginTop: 6 }}>
              Комментарий: {order.comment}
            </div>
          )}
          <div style={{ fontSize: 12, color: 'var(--hint)', marginTop: 8 }}>
            Статус обновляется автоматически каждые 5 сек, пока вкладка открыта
          </div>
        </div>
      )}

      {items.length > 0 && (
        <div className="card">
          <div style={{ fontWeight: 700, marginBottom: 10 }}>Состав заказа</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {items.map((line, idx) => (
              <div
                key={`${line.menu_item_id}-${idx}`}
                style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}
              >
                <span>
                  {line.title} × {line.quantity}
                </span>
                <span>{(Number(line.unit_price) * line.quantity).toFixed(0)}</span>
              </div>
            ))}
          </div>
          {order && (
            <div
              style={{
                borderTop: '1px solid var(--border)',
                marginTop: 12,
                paddingTop: 10,
                display: 'flex',
                justifyContent: 'space-between',
                fontWeight: 700,
              }}
            >
              <span>Итого</span>
              <span>{Number(order.total_price).toFixed(0)}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}