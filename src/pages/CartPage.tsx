import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { FoodImage } from '../components/FoodImage';
import { MainButton } from '../components/MainButton';
import { useBackButton } from '../components/useBackButton';
import { useAppState } from '../context/useAppState';
import { formatPrice, isValidPhone } from '../lib/orders';
import { apiFetch, hapticImpact, hapticSuccess } from '../lib/tg';

interface CreatedOrderState {
  id: number;
  totalPrice: number;
  fulfillmentType: 'delivery' | 'pickup';
  addressOrPickup: string;
  itemsCount: number;
}

export function CartPage() {
  const navigate = useNavigate();

  const {
    user,
    profile,
    pickupPoints,
    deliveryConfig,
    favoriteIds,
    cartItems,
    cartSubtotal,
    cartCount,
    updateCartItem,
    removeCartItem,
    clearCart,
    clearCartLocal,
    refreshCart,
  } = useAppState();

  const [step, setStep] = useState<'cart' | 'confirm' | 'success'>('cart');
  useBackButton(() => {
    if (step === 'confirm') {
      setStep('cart');
    } else {
      navigate('/');
    }
  });

  const defaultName =
    profile?.full_name ||
    [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
    '';
  const defaultPickup =
    profile?.last_pickup_point ||
    (pickupPoints.length > 0 ? `${pickupPoints[0].name} (${pickupPoints[0].address})` : '');

  const [fullNameDraft, setFullNameDraft] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [fulfillmentDraft, setFulfillmentDraft] = useState<'delivery' | 'pickup' | null>(null);
  const [streetDraft, setStreetDraft] = useState<string | null>(null);
  const [houseDraft, setHouseDraft] = useState<string | null>(null);
  const [apartmentDraft, setApartmentDraft] = useState<string | null>(null);
  const [deliveryCommentDraft, setDeliveryCommentDraft] = useState<string | null>(null);
  const [pickupPointDraft, setPickupPointDraft] = useState<string | null>(null);
  const [comment, setComment] = useState('');

  const fullName = fullNameDraft ?? defaultName;
  const phone = phoneDraft ?? (profile?.phone || '');
  const fulfillmentType = fulfillmentDraft ?? profile?.last_fulfillment_type ?? 'delivery';
  const street = streetDraft ?? (profile?.delivery_street || '');
  const house = houseDraft ?? (profile?.delivery_house || '');
  const apartment = apartmentDraft ?? (profile?.delivery_apartment || '');
  const deliveryComment = deliveryCommentDraft ?? (profile?.delivery_comment || '');
  const pickupPoint = pickupPointDraft ?? defaultPickup;

  const [reqId, setReqId] = useState(() => crypto.randomUUID());

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<CreatedOrderState | null>(null);

  const deliveryFee =
    fulfillmentType === 'delivery' &&
    cartSubtotal > 0 &&
    cartSubtotal < deliveryConfig.freeFrom
      ? deliveryConfig.fee
      : 0;
  const discountPrice = 0;
  const totalPrice = Math.max(0, cartSubtotal + deliveryFee - discountPrice);

  function validateForm(): boolean {
    if (cartItems.length === 0) return false;
    if (fullName.trim().length < 2) {
      setError('Укажите ФИО или имя для заказа');
      return false;
    }
    if (!isValidPhone(phone)) {
      setError('Укажите телефон в формате +373 777 12-345');
      return false;
    }
    if (fulfillmentType === 'delivery') {
      if (!street.trim() || !house.trim()) {
        setError('Укажите улицу и номер дома для доставки');
        return false;
      }
    }
    setError(null);
    return true;
  }

  function handleProceedToConfirm() {
    if (!validateForm()) return;
    hapticImpact('light');
    setReqId(crypto.randomUUID());
    setStep('confirm');
  }

  async function handleConfirmOrder() {
    if (submitting || cartItems.length === 0) return;
    if (!validateForm()) {
      setStep('cart');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        clientRequestId: reqId,
        useCart: true,
        items: cartItems.map((item) => ({
          menuItemId: item.menuItemId,
          sizeId: item.sizeId,
          addonIds: item.addonIds,
          sauceIds: item.sauceIds,
          exclusionIds: item.exclusionIds,
          quantity: item.quantity,
        })),
        fullName: fullName.trim(),
        phone: phone.trim(),
        fulfillmentType,
        deliveryStreet: fulfillmentType === 'delivery' ? street.trim() : undefined,
        deliveryHouse: fulfillmentType === 'delivery' ? house.trim() : undefined,
        deliveryApartment:
          fulfillmentType === 'delivery' && apartment.trim() ? apartment.trim() : undefined,
        deliveryComment:
          fulfillmentType === 'delivery' && deliveryComment.trim()
            ? deliveryComment.trim()
            : undefined,
        pickupPoint: fulfillmentType === 'pickup' ? pickupPoint : undefined,
        comment: comment.trim() || undefined,
      };

      const res = await apiFetch<{ order: { id: number; total_price: string | number } }>(
        '/api/orders',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );

      hapticSuccess();
      const addressOrPickup =
        fulfillmentType === 'delivery'
          ? [`${street.trim()}, д. ${house.trim()}`, apartment.trim() ? `кв. ${apartment.trim()}` : null]
              .filter(Boolean)
              .join(', ')
          : pickupPoint;

      setCreatedOrder({
        id: Number(res.order.id),
        totalPrice: Number(res.order.total_price ?? totalPrice),
        fulfillmentType,
        addressOrPickup,
        itemsCount: cartCount,
      });
      clearCartLocal();
      void refreshCart();
      setStep('success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось оформить заказ');
    } finally {
      setSubmitting(false);
    }
  }

  if (step === 'success' && createdOrder) {
    return (
      <div className="app-shell">
        <div className="app-container">
          <div className="card pop-in" style={{ textAlign: 'center', padding: '28px 18px', marginTop: 18 }}>
            <div
              style={{
                width: 60,
                height: 60,
                borderRadius: 999,
                background: 'var(--success-soft)',
                border: '1px solid rgba(34, 197, 94, 0.4)',
                color: 'var(--success)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 14,
              }}
            >
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>

            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Заказ оформлен!</h1>
            <div style={{ fontSize: 15, color: 'var(--accent)', fontWeight: 800, marginTop: 6 }}>
              Заказ №{createdOrder.id}
            </div>

            <div className="divider" />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left', fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--hint)' }}>Позиций</span>
                <strong>{createdOrder.itemsCount} шт.</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--hint)' }}>Способ получения</span>
                <strong>{createdOrder.fulfillmentType === 'delivery' ? 'Доставка' : 'Самовывоз'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ color: 'var(--hint)' }}>Адрес / точка</span>
                <strong style={{ textAlign: 'right' }}>{createdOrder.addressOrPickup}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15, marginTop: 4 }}>
                <span style={{ color: 'var(--hint)' }}>Итого</span>
                <strong style={{ color: 'var(--accent)' }}>{formatPrice(createdOrder.totalPrice)}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 20 }}>
              <button
                type="button"
                className="btn"
                onClick={() => navigate(`/orders/${createdOrder.id}`)}
              >
                Отследить статус заказа
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => navigate('/')}>
                На главную
              </button>
            </div>
          </div>
        </div>
        <BottomNav user={user} cartCount={0} favoritesCount={favoriteIds.size} />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div className={`app-container ${cartItems.length > 0 ? 'app-container--sticky' : ''}`}>
        <header className="page-header">
          <div>
            <h1 className="page-title">{step === 'confirm' ? 'Подтверждение' : 'Корзина'}</h1>
            <div className="page-subtitle">
              {cartCount > 0 ? `${cartCount} поз. на ${formatPrice(cartSubtotal)}` : 'Оформление заказа'}
            </div>
          </div>

          {cartItems.length > 0 && step === 'cart' && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void clearCart()}
            >
              Очистить
            </button>
          )}
          {step === 'confirm' && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setStep('cart')}
            >
              ← Изменить
            </button>
          )}
        </header>

        {cartItems.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: 30 }}>
            <div style={{ fontSize: 32, marginBottom: 8 }}>🌯</div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>Твоя корзина пока пуста 🌯</div>
            <div style={{ fontSize: 13, color: 'var(--hint)', marginTop: 6 }}>
              Соберите свою идеальную шаурму в меню.
            </div>
            <button
              type="button"
              className="btn"
              style={{ marginTop: 16 }}
              onClick={() => navigate('/')}
            >
              Перейти в меню
            </button>
          </div>
        ) : step === 'cart' ? (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
              {cartItems.map((item) => (
                <div key={item.id} className="card" style={{ padding: 12 }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                    <FoodImage src={item.imageUrl} alt={item.title} width={68} height={68} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ fontWeight: 700, fontSize: 15 }}>{item.title}</div>
                        <div style={{ fontWeight: 800, fontSize: 15, whiteSpace: 'nowrap' }}>
                          {formatPrice(item.lineTotal)}
                        </div>
                      </div>

                      {item.configSummary && (
                        <div style={{ fontSize: 12, color: 'var(--hint)', marginTop: 4 }}>
                          {item.configSummary}
                        </div>
                      )}

                      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>
                        {formatPrice(item.unitPrice)} за шт.
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      marginTop: 10,
                      paddingTop: 10,
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ display: 'flex', gap: 6 }}>
                      {item.isCustomizable && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => navigate(`/item/${item.menuItemId}?editCartId=${item.id}`)}
                        >
                          Настроить
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => void removeCartItem(item.id)}
                      >
                        Удалить
                      </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => void updateCartItem(item.id, { delta: -1 })}
                      >
                        −
                      </button>
                      <span style={{ minWidth: 20, textAlign: 'center', fontWeight: 700 }}>
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => void updateCartItem(item.id, { delta: 1 })}
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="card" style={{ marginBottom: 14 }}>
              <div className="section-label">Получатель</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="field-group">
                  <label htmlFor="checkout-fullname" className="field-label">
                    ФИО / Имя *
                  </label>
                  <input
                    id="checkout-fullname"
                    type="text"
                    className="input"
                    value={fullName}
                    onChange={(e) => setFullNameDraft(e.target.value)}
                    placeholder="Александр Коваленко"
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="checkout-phone" className="field-label">
                    Номер телефона *
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    className="input"
                    value={phone}
                    onChange={(e) => setPhoneDraft(e.target.value)}
                    placeholder="+373 777 12-345"
                  />
                </div>
              </div>
            </div>

            <div className="card" style={{ marginBottom: 14 }}>
              <div className="section-label">Способ получения</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${fulfillmentType === 'delivery' ? '' : 'btn-secondary'}`}
                  onClick={() => setFulfillmentDraft('delivery')}
                >
                  Доставка
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${fulfillmentType === 'pickup' ? '' : 'btn-secondary'}`}
                  onClick={() => setFulfillmentDraft('pickup')}
                >
                  Самовывоз
                </button>
              </div>

              {fulfillmentType === 'delivery' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="field-group">
                    <label htmlFor="delivery-street" className="field-label">
                      Город и улица *
                    </label>
                    <input
                      id="delivery-street"
                      type="text"
                      className="input"
                      value={street}
                      onChange={(e) => setStreetDraft(e.target.value)}
                      placeholder="Тирасполь, ул. 25 Октября"
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div className="field-group">
                      <label htmlFor="delivery-house" className="field-label">
                        Дом *
                      </label>
                      <input
                        id="delivery-house"
                        type="text"
                        className="input"
                        value={house}
                        onChange={(e) => setHouseDraft(e.target.value)}
                        placeholder="10"
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="delivery-apt" className="field-label">
                        Кв. / подъезд
                      </label>
                      <input
                        id="delivery-apt"
                        type="text"
                        className="input"
                        value={apartment}
                        onChange={(e) => setApartmentDraft(e.target.value)}
                        placeholder="кв. 12, под. 2"
                      />
                    </div>
                  </div>

                  <div className="field-group">
                    <label htmlFor="delivery-comment" className="field-label">
                      Комментарий курьеру
                    </label>
                    <input
                      id="delivery-comment"
                      type="text"
                      className="input"
                      value={deliveryComment}
                      onChange={(e) => setDeliveryCommentDraft(e.target.value)}
                      placeholder="Код подъезда 12, позвонить за 5 минут"
                    />
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {pickupPoints.map((pt) => {
                    const value = `${pt.name} (${pt.address})`;
                    const selected = pickupPoint === value;
                    return (
                      <button
                        key={pt.id}
                        type="button"
                        className={`option-row ${selected ? 'selected' : ''}`}
                        onClick={() => setPickupPointDraft(value)}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 14 }}>{pt.name}</div>
                          <div style={{ fontSize: 12, color: 'var(--hint)', marginTop: 2 }}>
                            {pt.address} · {pt.hours}
                          </div>
                        </div>
                        <span className="option-check option-radio">{selected ? '●' : ''}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="card" style={{ marginBottom: 14 }}>
              <div className="field-group">
                <label htmlFor="order-comment" className="field-label">
                  Комментарий к заказу
                </label>
                <input
                  id="order-comment"
                  type="text"
                  className="input"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Приборы, салфетки, пожелания по готовке"
                />
              </div>
            </div>

            <div className="card" style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--hint)' }}>Товары ({cartCount} шт.)</span>
                  <span>{formatPrice(cartSubtotal)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--hint)' }}>Доставка</span>
                  <span>{deliveryFee === 0 ? 'Бесплатно' : formatPrice(deliveryFee)}</span>
                </div>
                {fulfillmentType === 'delivery' && deliveryFee > 0 && (
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    Бесплатная доставка от {formatPrice(deliveryConfig.freeFrom)}
                  </div>
                )}
                <div className="divider" style={{ margin: '6px 0' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 17, fontWeight: 800 }}>
                  <span>Итого</span>
                  <span style={{ color: 'var(--accent)' }}>{formatPrice(totalPrice)}</span>
                </div>
              </div>
            </div>

            {error && <div className="error-banner">{error}</div>}
          </>
        ) : (
          <div className="pop-in" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="card">
              <div className="section-label">Состав заказа</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {cartItems.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 10,
                      paddingBottom: 8,
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>
                        {item.title} × {item.quantity}
                      </div>
                      {item.configSummary && (
                        <div style={{ fontSize: 12, color: 'var(--hint)', marginTop: 2 }}>
                          {item.configSummary}
                        </div>
                      )}
                    </div>
                    <strong style={{ whiteSpace: 'nowrap' }}>{formatPrice(item.lineTotal)}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="section-label">Данные доставки и контакты</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                <div>
                  <span style={{ color: 'var(--hint)' }}>Клиент: </span>
                  <strong>{fullName}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--hint)' }}>Телефон: </span>
                  <strong>{phone}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--hint)' }}>Получение: </span>
                  <strong>{fulfillmentType === 'delivery' ? 'Доставка' : 'Самовывоз'}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--hint)' }}>
                    {fulfillmentType === 'delivery' ? 'Адрес: ' : 'Пункт выдачи: '}
                  </span>
                  <strong>
                    {fulfillmentType === 'delivery'
                      ? [
                          `${street.trim()}, д. ${house.trim()}`,
                          apartment.trim() ? `кв. ${apartment.trim()}` : null,
                        ]
                          .filter(Boolean)
                          .join(', ')
                      : pickupPoint}
                  </strong>
                </div>
                {fulfillmentType === 'delivery' && deliveryComment.trim() && (
                  <div>
                    <span style={{ color: 'var(--hint)' }}>Курьеру: </span>
                    <span>{deliveryComment.trim()}</span>
                  </div>
                )}
                {comment.trim() && (
                  <div>
                    <span style={{ color: 'var(--hint)' }}>Комментарий: </span>
                    <span>{comment.trim()}</span>
                  </div>
                )}
              </div>

              <div className="divider" />

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--hint)' }}>Товары</span>
                  <span>{formatPrice(cartSubtotal)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--hint)' }}>Доставка</span>
                  <span>{deliveryFee === 0 ? 'Бесплатно' : formatPrice(deliveryFee)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18, fontWeight: 800, marginTop: 6 }}>
                  <span>К оплате</span>
                  <span style={{ color: 'var(--accent)' }}>{formatPrice(totalPrice)}</span>
                </div>
              </div>
            </div>

            {error && <div className="error-banner">{error}</div>}
          </div>
        )}
      </div>

      {cartItems.length > 0 && step === 'cart' && (
        <MainButton
          text={`Проверить заказ · ${formatPrice(totalPrice)}`}
          onClick={handleProceedToConfirm}
        />
      )}

      {cartItems.length > 0 && step === 'confirm' && (
        <MainButton
          text={`Подтвердить заказ · ${formatPrice(totalPrice)}`}
          loading={submitting}
          onClick={() => void handleConfirmOrder()}
        />
      )}

      {cartItems.length === 0 && (
        <BottomNav user={user} cartCount={cartCount} favoritesCount={favoriteIds.size} />
      )}
    </div>
  );
}
