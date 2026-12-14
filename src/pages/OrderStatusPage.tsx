import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useBackButton } from '../components/useBackButton';
import {
  formatOrderDate,
  formatPrice,
  STATUS_LABELS,
  type OrderLine,
} from '../lib/orders';
import { apiFetch } from '../lib/tg';

interface OrderInfo {
  id: number;
  status: string;
  total_price: string | number;
  comment: string | null;
  created_at: string;
}

export function OrderStatusPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  useBackButton(() => navigate('/orders'));

  const [order, setOrder] = useState<OrderInfo | null>(null);
  const [items, setItems] = useState<OrderLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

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
    if (!id) return;
    let active = true;

    apiFetch<{ order: OrderInfo; items: OrderLine[] }>(`/api/orders/${id}`)
      .then((data) => {
        if (!active) return;
        setOrder(data.order);
        setItems(data.items ?? []);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Не удалось загрузить заказ');
        }
      });

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadOrder();
      }
    }, 5000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [id, loadOrder]);

  async function handleCancel() {
    if (!order || order.status !== 'new' || cancelling) return;
    setCancelling(true);
    try {
      const res = await apiFetch<{ order: OrderInfo }>(`/api/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled' }),
      });
      setOrder(res.order);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отменить заказ');
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="app-container">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/')}>
          В меню
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => navigate('/orders')}
        >
          Мои заказы
        </button>
        <h1 style={{ margin: 0, fontSize: 22 }}>Заказ #{id}</h1>
      </div>

      {error && <p style={{ color: '#dc2626' }}>{error}</p>}

      {order && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--hint)' }}>Текущий статус</span>
            <span style={{ fontSize: 12, color: 'var(--hint)' }}>
              {formatOrderDate(order.created_at)}
            </span>
          </div>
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

          {order.status === 'new' && (
            <div style={{ marginTop: 12 }}>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={cancelling}
                onClick={handleCancel}
              >
                {cancelling ? 'Отмена...' : 'Отменить заказ'}
              </button>
            </div>
          )}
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
                <span>{formatPrice(Number(line.unit_price) * line.quantity)}</span>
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
              <span>{formatPrice(order.total_price)}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
