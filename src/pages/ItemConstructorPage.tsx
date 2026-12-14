import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FoodImage } from '../components/FoodImage';
import { MainButton } from '../components/MainButton';
import { useBackButton } from '../components/useBackButton';
import { useAppState } from '../context/useAppState';
import { formatDeltaPrice, formatPrice } from '../lib/orders';
import { hapticImpact, hapticSuccess } from '../lib/tg';

const EMPTY_IDS: number[] = [];

export function ItemConstructorPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const editCartIdParam = searchParams.get('editCartId');
  const editCartId = editCartIdParam ? Number(editCartIdParam) : null;

  const {
    items,
    modifiers,
    menuLoading,
    favoriteIds,
    cartItems,
    toggleFavorite,
    addToCart,
    updateCartItem,
  } = useAppState();

  const itemId = Number(id);
  const item = items.find((m) => m.id === itemId) ?? null;
  const editingCartItem = editCartId
    ? cartItems.find((c) => c.id === editCartId) ?? null
    : null;

  useBackButton(() => navigate(editingCartItem ? '/cart' : '/'));

  const defaultSizeId = useMemo(() => {
    const def = modifiers.sizes.find((s) => s.is_default) ?? modifiers.sizes[0];
    return def ? def.id : null;
  }, [modifiers.sizes]);

  const defaultSauceIds = useMemo(
    () => modifiers.sauces.filter((s) => s.is_default).map((s) => s.id),
    [modifiers.sauces]
  );

  const [sizeIdDraft, setSizeIdDraft] = useState<number | null>(null);
  const [addonIdsDraft, setAddonIdsDraft] = useState<number[] | null>(null);
  const [sauceIdsDraft, setSauceIdsDraft] = useState<number[] | null>(null);
  const [exclusionIdsDraft, setExclusionIdsDraft] = useState<number[] | null>(null);
  const [quantityDraft, setQuantityDraft] = useState<number | null>(null);

  const sizeId = sizeIdDraft ?? editingCartItem?.sizeId ?? defaultSizeId;
  const addonIds = addonIdsDraft ?? editingCartItem?.addonIds ?? EMPTY_IDS;
  const sauceIds = sauceIdsDraft ?? editingCartItem?.sauceIds ?? defaultSauceIds;
  const exclusionIds = exclusionIdsDraft ?? editingCartItem?.exclusionIds ?? EMPTY_IDS;
  const quantity = quantityDraft ?? editingCartItem?.quantity ?? 1;

  const [submitting, setSubmitting] = useState(false);
  const [addedSuccess, setAddedSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCustomizable = item ? item.is_customizable !== false : true;

  const selectedSize = useMemo(
    () => modifiers.sizes.find((s) => s.id === sizeId) ?? null,
    [modifiers.sizes, sizeId]
  );

  const unitPrice = useMemo(() => {
    if (!item) return 0;
    const base = Number(item.price);
    if (!isCustomizable) return Math.max(1, base);
    const sizeDelta = selectedSize ? Number(selectedSize.price_delta) : 0;
    const addonsSum = modifiers.addons
      .filter((a) => addonIds.includes(a.id))
      .reduce((acc, a) => acc + Number(a.price), 0);
    const saucesSum = modifiers.sauces
      .filter((s) => sauceIds.includes(s.id))
      .reduce((acc, s) => acc + Number(s.price), 0);
    return Math.max(1, base + sizeDelta + addonsSum + saucesSum);
  }, [item, isCustomizable, selectedSize, modifiers.addons, modifiers.sauces, addonIds, sauceIds]);

  const totalPrice = unitPrice * quantity;

  function toggleInList(
    current: number[],
    setter: (next: number[]) => void,
    targetId: number
  ) {
    hapticImpact('light');
    setter(
      current.includes(targetId)
        ? current.filter((x) => x !== targetId)
        : [...current, targetId]
    );
  }

  async function handleSave() {
    if (!item || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        menuItemId: item.id,
        sizeId: isCustomizable ? sizeId : null,
        addonIds: isCustomizable ? addonIds : [],
        sauceIds: isCustomizable ? sauceIds : [],
        exclusionIds: isCustomizable ? exclusionIds : [],
        quantity,
      };

      if (editingCartItem) {
        await updateCartItem(editingCartItem.id, payload);
        hapticSuccess();
        navigate('/cart');
      } else {
        await addToCart(payload);
        hapticSuccess();
        setAddedSuccess(true);
        window.setTimeout(() => {
          navigate('/');
        }, 650);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить позицию');
    } finally {
      setSubmitting(false);
    }
  }

  if (menuLoading && !item) {
    return (
      <div className="app-shell">
        <div className="app-container">
          <div className="skeleton" style={{ height: 220, marginBottom: 14 }} />
          <div className="skeleton" style={{ height: 120 }} />
        </div>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="app-shell">
        <div className="app-container">
          <div className="card" style={{ textAlign: 'center', padding: 28 }}>
            <h2 style={{ marginTop: 0 }}>Блюдо не найдено</h2>
            <p style={{ color: 'var(--hint)', fontSize: 13 }}>
              Возможно, оно скрыто или удалено из меню.
            </p>
            <button type="button" className="btn" onClick={() => navigate('/')}>
              Вернуться в меню
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isFav = favoriteIds.has(item.id);

  return (
    <div className="app-shell">
      <div className="app-container app-container--sticky">
        <div className="page-header">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => navigate(editingCartItem ? '/cart' : '/')}
          >
            ← {editingCartItem ? 'В корзину' : 'В каталог'}
          </button>

          <button
            type="button"
            className={`icon-btn ${isFav ? 'active' : ''}`}
            aria-label={isFav ? 'Убрать из избранного' : 'Добавить в избранное'}
            onClick={() => void toggleFavorite(item.id)}
          >
            <svg
              width="18"
              height="18"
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
        </div>

        <div className="card" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <FoodImage src={item.image_url} alt={item.title} width={104} height={104} radius={14} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>{item.title}</h1>
              {item.description && (
                <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--hint)' }}>
                  {item.description}
                </p>
              )}
              <div style={{ marginTop: 8, fontSize: 13, color: 'var(--muted)' }}>
                Базовая цена: <strong style={{ color: 'var(--text)' }}>{formatPrice(item.price)}</strong>
              </div>
            </div>
          </div>
        </div>

        {isCustomizable && modifiers.sizes.length > 0 && (
          <div className="card" style={{ marginBottom: 14 }}>
            <div className="section-label">Размер</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {modifiers.sizes.map((sz) => {
                const selected = sizeId === sz.id;
                return (
                  <button
                    key={sz.id}
                    type="button"
                    className={`option-row ${selected ? 'selected' : ''}`}
                    onClick={() => {
                      hapticImpact('light');
                      setSizeIdDraft(sz.id);
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="option-check option-radio">{selected ? '●' : ''}</span>
                      <span style={{ fontWeight: 600, fontSize: 14 }}>{sz.name}</span>
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: selected ? 'var(--accent)' : 'var(--hint)' }}>
                      {formatDeltaPrice(sz.price_delta)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isCustomizable && modifiers.sauces.length > 0 && (
          <div className="card" style={{ marginBottom: 14 }}>
            <div className="section-label">Соусы</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {modifiers.sauces.map((sauce) => {
                const selected = sauceIds.includes(sauce.id);
                return (
                  <button
                    key={sauce.id}
                    type="button"
                    className={`option-row ${selected ? 'selected' : ''}`}
                    onClick={() => toggleInList(sauceIds, setSauceIdsDraft, sauce.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="option-check">{selected ? '✓' : ''}</span>
                      <span style={{ fontWeight: 600, fontSize: 14 }}>{sauce.name}</span>
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: selected ? 'var(--accent)' : 'var(--hint)' }}>
                      {sauce.price === 0 ? 'Бесплатно' : `+${formatPrice(sauce.price)}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isCustomizable && modifiers.addons.length > 0 && (
          <div className="card" style={{ marginBottom: 14 }}>
            <div className="section-label">Дополнительные ингредиенты</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {modifiers.addons.map((addon) => {
                const selected = addonIds.includes(addon.id);
                return (
                  <button
                    key={addon.id}
                    type="button"
                    className={`option-row ${selected ? 'selected' : ''}`}
                    onClick={() => toggleInList(addonIds, setAddonIdsDraft, addon.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="option-check">{selected ? '✓' : ''}</span>
                      <span style={{ fontWeight: 600, fontSize: 14 }}>{addon.name}</span>
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: selected ? 'var(--accent)' : 'var(--hint)' }}>
                      +{formatPrice(addon.price)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isCustomizable && modifiers.exclusions.length > 0 && (
          <div className="card" style={{ marginBottom: 14 }}>
            <div className="section-label">Убрать ингредиенты</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {modifiers.exclusions.map((excl) => {
                const selected = exclusionIds.includes(excl.id);
                return (
                  <button
                    key={excl.id}
                    type="button"
                    className={`option-row ${selected ? 'selected' : ''}`}
                    onClick={() => toggleInList(exclusionIds, setExclusionIdsDraft, excl.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="option-check">{selected ? '✓' : ''}</span>
                      <span style={{ fontWeight: 600, fontSize: 14 }}>{excl.name}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div
          className="card"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
          }}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Количество</div>
            <div style={{ fontSize: 12, color: 'var(--hint)' }}>
              {formatPrice(unitPrice)} за шт.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={quantity <= 1}
              onClick={() => {
                hapticImpact('light');
                setQuantityDraft(Math.max(1, quantity - 1));
              }}
              style={{ width: 38 }}
            >
              −
            </button>
            <span style={{ minWidth: 24, textAlign: 'center', fontWeight: 800, fontSize: 16 }}>
              {quantity}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={quantity >= 50}
              onClick={() => {
                hapticImpact('light');
                setQuantityDraft(Math.min(50, quantity + 1));
              }}
              style={{ width: 38 }}
            >
              +
            </button>
          </div>
        </div>

        {error && <div className="error-banner">{error}</div>}
      </div>

      <MainButton
        text={
          addedSuccess
            ? 'Добавлено в корзину ✓'
            : editingCartItem
              ? `Сохранить изменения · ${formatPrice(totalPrice)}`
              : `В корзину · ${formatPrice(totalPrice)}`
        }
        loading={submitting}
        disabled={addedSuccess}
        onClick={() => void handleSave()}
      />
    </div>
  );
}
