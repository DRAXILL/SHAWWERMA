import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { FoodImage } from '../components/FoodImage';
import { useAppState } from '../context/useAppState';
import { formatPrice, type MenuItem } from '../lib/orders';

export type { MenuItem };

export function MenuPage() {
  const navigate = useNavigate();
  const {
    user,
    profile,
    categories,
    items,
    modifiers,
    menuLoading,
    menuError,
    favoriteIds,
    cartCount,
    cartSubtotal,
    refreshMenu,
    toggleFavorite,
    addToCart,
  } = useAppState();

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | 'all'>('all');
  const [addingId, setAddingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const visibleItems =
    selectedCategoryId === 'all'
      ? items
      : items.filter((item) => item.category_id === selectedCategoryId);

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
      setFeedback(`«${item.title}» добавлена в корзину`);
      window.setTimeout(() => setFeedback(null), 2200);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Не удалось добавить');
    } finally {
      setAddingId(null);
    }
  }

  const displayName = profile?.full_name || user?.firstName || 'Гость';

  return (
    <div className="app-shell">
      <div className="app-container">
        <header className="page-header">
          <div>
            <div className="brand-mark">
              <span className="brand-dot" />
              <h1 className="page-title">SHAWWERMA</h1>
            </div>
            <div className="page-subtitle">
              {displayName}
              {user?.isAdmin ? ' · Администратор' : ''}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Link to="/profile" className="btn btn-secondary btn-sm">
              Профиль
            </Link>
            {cartCount > 0 && (
              <Link to="/cart" className="btn btn-sm">
                {formatPrice(cartSubtotal)}
              </Link>
            )}
          </div>
        </header>

        {feedback && (
          <div
            className="card pop-in"
            style={{
              marginBottom: 12,
              padding: '10px 12px',
              borderColor: 'var(--accent-border)',
              background: 'var(--accent-soft)',
              fontSize: 13,
              fontWeight: 600,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>{feedback}</span>
            <Link to="/cart" style={{ color: 'var(--accent)', textDecoration: 'none', fontWeight: 700 }}>
              В корзину →
            </Link>
          </div>
        )}

        {categories.length > 0 && (
          <div className="tabs-row" role="tablist" aria-label="Категории меню">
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

        {menuLoading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[1, 2, 3].map((n) => (
              <div key={n} className="skeleton" style={{ height: 112 }} />
            ))}
          </div>
        )}

        {menuError && (
          <div className="error-banner">
            <span>{menuError}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void refreshMenu()}>
              Повторить
            </button>
          </div>
        )}

        {!menuLoading && !menuError && visibleItems.length === 0 && (
          <div className="card" style={{ textAlign: 'center', padding: 28 }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>В этой категории пока пусто</div>
            <div style={{ fontSize: 13, color: 'var(--hint)', marginTop: 6 }}>
              Попробуйте выбрать другую категорию или вернитесь позже.
            </div>
          </div>
        )}

        {!menuLoading && !menuError && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {visibleItems.map((item) => {
              const isFav = favoriteIds.has(item.id);
              const isAdding = addingId === item.id;
              return (
                <div key={item.id} className="card" style={{ padding: 12 }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'stretch' }}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => navigate(`/item/${item.id}`)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') navigate(`/item/${item.id}`);
                      }}
                      style={{ cursor: 'pointer', display: 'flex', gap: 12, flex: 1, minWidth: 0 }}
                    >
                      <FoodImage src={item.image_url} alt={item.title} width={88} height={88} />
                      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 16, lineHeight: 1.25 }}>
                            {item.title}
                          </div>
                          {item.description && (
                            <div
                              style={{
                                color: 'var(--hint)',
                                fontSize: 12.5,
                                marginTop: 4,
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                            >
                              {item.description}
                            </div>
                          )}
                        </div>
                        <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--text)', marginTop: 8 }}>
                          {item.is_customizable !== false ? `от ${formatPrice(item.price)}` : formatPrice(item.price)}
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        alignItems: 'flex-end',
                        gap: 8,
                      }}
                    >
                      <button
                        type="button"
                        className={`icon-btn ${isFav ? 'active' : ''}`}
                        aria-label={isFav ? 'Убрать из избранного' : 'В избранное'}
                        onClick={() => void toggleFavorite(item.id)}
                      >
                        <svg
                          width="17"
                          height="17"
                          viewBox="0 0 24 24"
                          fill={isFav ? 'currentColor' : 'none'}
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path
                            d="M12 20.5s-7.5-4.6-9.5-9.2C.9 7.6 3.5 4 7.2 4c2 0 3.7 1 4.8 2.6C13.1 5 14.8 4 16.8 4c3.7 0 6.3 3.6 4.7 7.3-2 4.6-9.5 9.2-9.5 9.2Z"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>

                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => navigate(`/item/${item.id}`)}
                          title="Настроить"
                        >
                          Собрать
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={isAdding}
                          onClick={() => void handleQuickAdd(item)}
                          aria-label={`Быстро добавить ${item.title}`}
                        >
                          {isAdding ? '…' : '+'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <BottomNav user={user} cartCount={cartCount} favoritesCount={favoriteIds.size} />
    </div>
  );
}
