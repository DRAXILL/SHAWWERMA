import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { FoodImage } from '../components/FoodImage';
import { useBackButton } from '../components/useBackButton';
import { useAppState } from '../context/useAppState';
import { formatPrice, type MenuItem } from '../lib/orders';

export function FavoritesPage() {
  const navigate = useNavigate();
  useBackButton(() => navigate('/'));

  const {
    user,
    items,
    modifiers,
    favoriteIds,
    favoriteItems,
    cartCount,
    toggleFavorite,
    addToCart,
  } = useAppState();

  const [addingId, setAddingId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const resolvedFavorites: MenuItem[] =
    favoriteItems.length > 0
      ? favoriteItems.filter((item) => favoriteIds.has(item.id))
      : items.filter((item) => favoriteIds.has(item.id));

  const defaultSize = modifiers.sizes.find((s) => s.is_default) ?? modifiers.sizes[0] ?? null;
  const defaultSauce = modifiers.sauces.find((s) => s.is_default) ?? null;

  async function handleQuickAdd(item: MenuItem) {
    if (addingId !== null) return;
    setAddingId(item.id);
    try {
      await addToCart({
        menuItemId: item.id,
        sizeId: item.is_customizable !== false && defaultSize ? defaultSize.id : null,
        sauceIds: item.is_customizable !== false && defaultSauce ? [defaultSauce.id] : [],
        addonIds: [],
        exclusionIds: [],
        quantity: 1,
      });
      setToast(`«${item.title}» добавлена в корзину`);
      window.setTimeout(() => setToast(null), 2000);
    } finally {
      setAddingId(null);
    }
  }

  return (
    <div className="app-shell">
      <div className="app-container">
        <header className="page-header">
          <div>
            <h1 className="page-title">Избранное</h1>
            <div className="page-subtitle">Любимые позиции всегда под рукой</div>
          </div>
        </header>

        {toast && (
          <div
            className="card pop-in"
            style={{
              marginBottom: 12,
              padding: '10px 12px',
              borderColor: 'var(--accent-border)',
              background: 'var(--accent-soft)',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            {toast}
          </div>
        )}

        {resolvedFavorites.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: 28 }}>
            <div style={{ fontSize: 28, marginBottom: 8 }}>🤍</div>
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
              Здесь пока ничего нет. Самое время найти свою любимую шаурму!
            </div>
            <button
              type="button"
              className="btn"
              style={{ marginTop: 12 }}
              onClick={() => navigate('/')}
            >
              Открыть меню
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {resolvedFavorites.map((item) => (
              <div key={item.id} className="card" style={{ padding: 12 }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/item/${item.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') navigate(`/item/${item.id}`);
                    }}
                    style={{ cursor: 'pointer', display: 'flex', gap: 12, flex: 1, minWidth: 0 }}
                  >
                    <FoodImage src={item.image_url} alt={item.title} width={78} height={78} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>{item.title}</div>
                      {item.description && (
                        <div style={{ fontSize: 12.5, color: 'var(--hint)', marginTop: 3 }}>
                          {item.description}
                        </div>
                      )}
                      <div style={{ fontWeight: 800, fontSize: 15, marginTop: 6 }}>
                        {formatPrice(item.price)}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="icon-btn active"
                    aria-label="Убрать из избранного"
                    onClick={() => void toggleFavorite(item.id)}
                  >
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2">
                      <path
                        d="M12 20.5s-7.5-4.6-9.5-9.2C.9 7.6 3.5 4 7.2 4c2 0 3.7 1 4.8 2.6C13.1 5 14.8 4 16.8 4c3.7 0 6.3 3.6 4.7 7.3-2 4.6-9.5 9.2-9.5 9.2Z"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => navigate(`/item/${item.id}`)}
                  >
                    Настроить
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ flex: 1 }}
                    disabled={addingId === item.id}
                    onClick={() => void handleQuickAdd(item)}
                  >
                    {addingId === item.id ? 'Добавляем...' : 'В корзину'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <BottomNav user={user} cartCount={cartCount} favoritesCount={favoriteIds.size} />
    </div>
  );
}
