import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { useBackButton } from '../components/useBackButton';
import { useAppState } from '../context/useAppState';
import {
  CLOSED_STATUSES,
  formatOrderDate,
  formatPrice,
  STATUS_LABELS,
  type OrderInfo,
  type OrderLine,
} from '../lib/orders';
import { apiFetch } from '../lib/tg';

export function OrderStatusPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  useBackButton(() => navigate('/orders'));

  const { user, cartCount, favoriteIds } = useAppState();
  const [order, setOrder] = useState<OrderInfo | null>(null);
  const [items, setItems] = useState<OrderLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;

    const fetchOrder = () => {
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
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    fetchOrder();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchOrder();
      }
    }, 5000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [id]);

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

  const badgeClass =
    order?.status === 'cancelled'
      ? 'status-badge--danger'
      : order && CLOSED_STATUSES.has(order.status)
        ? 'status-badge--success'
        : 'status-badge--active';

  return (
    <div className="app-shell">
      <div className="app-container">
        <header className="page-header">
          <div>
            <h1 className="page-title">Заказ #{id}</h1>
            {order && <div className="page-subtitle">{formatOrderDate(order.created_at)}</div>}
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/orders')}>
            Все заказы
          </button>
        </header>

        {loading && <div className="skeleton" style={{ height: 140 }} />}
        {error && <div className="error-banner">{error}</div>}

        {order && (
          <div className="card" style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="section-label" style={{ marginBottom: 0 }}>
                Статус заказа
              </span>
              <span className={`status-badge ${badgeClass}`}>
                {STATUS_LABELS[order.status] ?? order.status}
              </span>
            </div>

            <div className="divider" />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
              <div>
                <span style={{ color: 'var(--hint)' }}>Получение: </span>
                <strong>{order.fulfillment_type === 'pickup' ? 'Самовывоз' : 'Доставка'}</strong>
              </div>
              {order.fulfillment_type === 'pickup' && order.pickup_point && (
                <div>
                  <span style={{ color: 'var(--hint)' }}>Точка: </span>
                  <span>{order.pickup_point}</span>
                </div>
              )}
              {order.fulfillment_type !== 'pickup' && order.delivery_street && (
                <div>
                  <span style={{ color: 'var(--hint)' }}>Адрес: </span>
                  <span>
                    {order.delivery_street}, д. {order.delivery_house}
                    {order.delivery_apartment ? `, ${order.delivery_apartment}` : ''}
                  </span>
                </div>
              )}
              {order.customer_full_name && (
                <div>
                  <span style={{ color: 'var(--hint)' }}>Получатель: </span>
                  <span>
                    {order.customer_full_name}
                    {order.customer_phone ? ` (${order.customer_phone})` : ''}
                  </span>
                </div>
              )}
              {order.comment && (
                <div>
                  <span style={{ color: 'var(--hint)' }}>Комментарий: </span>
                  <span>{order.comment}</span>
                </div>
              )}
            </div>

            <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 10 }}>
              Статус обновляется автоматически каждые 5 секунд
            </div>

            {order.status === 'new' && (
              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={cancelling}
                  onClick={() => void handleCancel()}
                >
                  {cancelling ? 'Отмена...' : 'Отменить заказ'}
                </button>
              </div>
            )}
          </div>
        )}

        {items.length > 0 && (
          <div className="card">
            <div className="section-label">Состав заказа</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {items.map((line, idx) => (
                <div
                  key={`${line.menu_item_id}-${idx}`}
                  style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 14 }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {line.title} × {line.quantity}
                    </div>
                    {line.config_summary && (
                      <div style={{ fontSize: 12, color: 'var(--hint)', marginTop: 2 }}>
                        {line.config_summary}
                      </div>
                    )}
                  </div>
                  <strong style={{ whiteSpace: 'nowrap' }}>
                    {formatPrice(Number(line.unit_price) * line.quantity)}
                  </strong>
                </div>
              ))}
            </div>

            {order && (
              <>
                <div className="divider" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14 }}>
                  {Number(order.delivery_price ?? 0) > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--hint)' }}>Доставка</span>
                      <span>{formatPrice(order.delivery_price!)}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 16 }}>
                    <span>Итого</span>
                    <span style={{ color: 'var(--accent)' }}>{formatPrice(order.total_price)}</span>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <BottomNav user={user} cartCount={cartCount} favoritesCount={favoriteIds.size} />
    </div>
  );
}
