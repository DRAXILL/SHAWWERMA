import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainButton } from '../components/MainButton';
import { useBackButton } from '../components/useBackButton';
import { formatPrice, type MenuItem } from '../lib/orders';
import { apiFetch } from '../lib/tg';

interface CartPageProps {
  cart: Record<number, number>;
  onChangeQty: (itemId: number, delta: number) => void;
  onClearCart: () => void;
}

export function CartPage({ cart, onChangeQty, onClearCart }: CartPageProps) {
  const navigate = useNavigate();
  useBackButton(() => navigate('/'));

  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ items: MenuItem[] }>('/api/menu')
      .then((data) => setMenu(data.items ?? []))
      .catch(() => {});
  }, []);

  const entries = Object.entries(cart)
    .map(([idStr, qty]) => {
      const id = Number(idStr);
      const item = menu.find((m) => m.id === id);
      if (!item || qty <= 0) return null;
      return { item, qty };
    })
    .filter((x): x is { item: MenuItem; qty: number } => x !== null);

  const totalSum = entries.reduce((sum, { item, qty }) => sum + Number(item.price) * qty, 0);

  async function handleCreateOrder() {
    if (entries.length === 0 || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        items: entries.map(({ item, qty }) => ({ menuItemId: item.id, quantity: qty })),
        comment: comment.trim() || undefined,
      };
      const res = await apiFetch<{ order: { id: number } }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onClearCart();
      navigate(`/orders/${res.order.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось оформить заказ');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="app-container">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/')}>
          В меню
        </button>
        <h1 style={{ margin: 0, fontSize: 22 }}>Корзина</h1>
      </div>

      {entries.length === 0 ? (
        <div className="card" style={{ textAlign: 'center' }}>
          <p style={{ color: 'var(--hint)', marginTop: 0 }}>В корзине пока пусто</p>
          <button type="button" className="btn" onClick={() => navigate('/')}>
            Перейти в меню
          </button>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
            {entries.map(({ item, qty }) => (
              <div
                key={item.id}
                className="card"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <div>
                  <div style={{ fontWeight: 700 }}>{item.title}</div>
                  <div style={{ color: 'var(--hint)', fontSize: 13 }}>
                    {formatPrice(item.price)} × {qty} = {formatPrice(Number(item.price) * qty)}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onChangeQty(item.id, -1)}
                  >
                    −
                  </button>
                  <span style={{ minWidth: 18, textAlign: 'center' }}>{qty}</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onChangeQty(item.id, 1)}
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="card" style={{ marginBottom: 14 }}>
            <label
              htmlFor="order-comment"
              style={{ display: 'block', fontSize: 13, color: 'var(--hint)', marginBottom: 6 }}
            >
              Комментарий к заказу (соус, острота, самовывоз)
            </label>
            <input
              id="order-comment"
              type="text"
              className="input"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Например: побольше чесночного соуса"
            />
          </div>

          {error && <p style={{ color: '#dc2626', marginBottom: 12 }}>{error}</p>}

          <div
            className="card"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 14,
            }}
          >
            <div style={{ fontSize: 14, color: 'var(--hint)' }}>Итого к оплате</div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{formatPrice(totalSum)}</div>
          </div>

          <MainButton
            text={`Оформить заказ · ${formatPrice(totalSum)}`}
            loading={submitting}
            disabled={entries.length === 0}
            onClick={handleCreateOrder}
          />
        </>
      )}
    </div>
  );
}
