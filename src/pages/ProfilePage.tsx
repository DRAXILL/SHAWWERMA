import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { useBackButton } from '../components/useBackButton';
import { useAppState } from '../context/useAppState';
import { hapticSuccess } from '../lib/tg';

export function ProfilePage() {
  const navigate = useNavigate();
  useBackButton(() => navigate('/'));

  const { user, profile, cartCount, favoriteIds, updateProfile } = useAppState();

  const defaultName =
    profile?.full_name ||
    [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
    '';

  const [fullNameDraft, setFullNameDraft] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [streetDraft, setStreetDraft] = useState<string | null>(null);
  const [houseDraft, setHouseDraft] = useState<string | null>(null);
  const [apartmentDraft, setApartmentDraft] = useState<string | null>(null);
  const [deliveryCommentDraft, setDeliveryCommentDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fullName = fullNameDraft ?? defaultName;
  const phone = phoneDraft ?? (profile?.phone || '');
  const street = streetDraft ?? (profile?.delivery_street || '');
  const house = houseDraft ?? (profile?.delivery_house || '');
  const apartment = apartmentDraft ?? (profile?.delivery_apartment || '');
  const deliveryComment = deliveryCommentDraft ?? (profile?.delivery_comment || '');

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setSavedNotice(null);

    try {
      await updateProfile({
        fullName: fullName.trim() || null,
        phone: phone.trim() || null,
        deliveryStreet: street.trim() || null,
        deliveryHouse: house.trim() || null,
        deliveryApartment: apartment.trim() || null,
        deliveryComment: deliveryComment.trim() || null,
      });
      hapticSuccess();
      setSavedNotice('Данные сохранены и будут подставляться при заказе');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить профиль');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="app-shell">
      <div className="app-container">
        <header className="page-header">
          <div>
            <h1 className="page-title">Профиль</h1>
            <div className="page-subtitle">
              {user ? `Telegram ID: ${user.id}${user.username ? ` · @${user.username}` : ''}` : 'Ваши данные'}
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/')}>
            Меню
          </button>
        </header>

        <form onSubmit={(e) => void handleSave(e)} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="section-label" style={{ marginBottom: 0 }}>
            Контакты и адрес доставки
          </div>

          <div className="field-group">
            <label htmlFor="profile-name" className="field-label">
              ФИО / Имя
            </label>
            <input
              id="profile-name"
              type="text"
              className="input"
              value={fullName}
              onChange={(e) => setFullNameDraft(e.target.value)}
              placeholder="Александр Коваленко"
            />
          </div>

          <div className="field-group">
            <label htmlFor="profile-phone" className="field-label">
              Номер телефона
            </label>
            <input
              id="profile-phone"
              type="tel"
              className="input"
              value={phone}
              onChange={(e) => setPhoneDraft(e.target.value)}
              placeholder="+373 777 12-345"
            />
          </div>

          <div className="field-group">
            <label htmlFor="profile-street" className="field-label">
              Город и улица
            </label>
            <input
              id="profile-street"
              type="text"
              className="input"
              value={street}
              onChange={(e) => setStreetDraft(e.target.value)}
              placeholder="Тирасполь, ул. 25 Октября"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div className="field-group">
              <label htmlFor="profile-house" className="field-label">
                Дом
              </label>
              <input
                id="profile-house"
                type="text"
                className="input"
                value={house}
                onChange={(e) => setHouseDraft(e.target.value)}
                placeholder="10"
              />
            </div>

            <div className="field-group">
              <label htmlFor="profile-apt" className="field-label">
                Кв. / подъезд
              </label>
              <input
                id="profile-apt"
                type="text"
                className="input"
                value={apartment}
                onChange={(e) => setApartmentDraft(e.target.value)}
                placeholder="кв. 12"
              />
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="profile-comment" className="field-label">
              Комментарий курьеру
            </label>
            <input
              id="profile-comment"
              type="text"
              className="input"
              value={deliveryComment}
              onChange={(e) => setDeliveryCommentDraft(e.target.value)}
              placeholder="Код подъезда, ориентир"
            />
          </div>

          {error && <div className="error-banner" style={{ marginBottom: 0 }}>{error}</div>}
          {savedNotice && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--success-soft)',
                border: '1px solid rgba(34, 197, 94, 0.35)',
                color: '#86efac',
                fontSize: 13,
              }}
            >
              {savedNotice}
            </div>
          )}

          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Сохранение...' : 'Сохранить профиль'}
          </button>
        </form>
      </div>

      <BottomNav user={user} cartCount={cartCount} favoritesCount={favoriteIds.size} />
    </div>
  );
}
